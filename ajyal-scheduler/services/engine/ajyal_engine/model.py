"""تحويل صفوف قاعدة البيانات إلى مسألة جدولة جاهزة للمحرك.

المدخل: dict[table_name, list[row]] بأسماء أعمدة قاعدة البيانات نفسها (كما تُرجعها Supabase
أو كما يولدها demo.build). كل المنطق هنا — الواجهة ترسل الصفوف كما هي فقط.

مفاهيم:
- Slot: خانة حصة فعلية (مرحلة، يوم، رقم الحصة) لها بداية ونهاية بالدقائق.
- Requirement: مادة × فصل بعدد حصص أسبوعي ومتصلة، ومعلم مثبت أو مرشحون مؤهلون.
- DutySlot: احتياج مناوبة (موقع × فترة) في يوم محدد.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from itertools import combinations
from typing import Any

WEEKDAY_NAMES = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]


def to_min(t: str) -> int:
    h, m = str(t).split(":")[:2]
    return int(h) * 60 + int(m)


def fmt_min(m: int) -> str:
    h, mm = divmod(m, 60)
    h12 = h - 12 if h > 12 else h
    return f"{h12}:{mm:02d}"


@dataclass(frozen=True)
class Slot:
    idx: int
    stage: str
    day: int
    period: int     # رقم الحصة في المرحلة
    seq: int        # الترتيب داخل اليوم (يشمل الفسح) لمعرفة التجاور
    start: int
    end: int

    def overlaps(self, s: int, e: int, gap: int = 0) -> bool:
        return self.start < e + gap and s < self.end + gap


@dataclass
class Stage:
    id: str
    name: str
    code: str
    transition: int
    days: list[int]
    slots: list[Slot] = field(default_factory=list)
    # day -> قائمة الخانات مرتبة
    by_day: dict[int, list[Slot]] = field(default_factory=dict)
    # أزواج متجاورة (بلا فسحة بينهما) صالحة للحصة المتصلة
    adjacent: dict[int, int] = field(default_factory=dict)   # slot.idx -> next slot.idx
    last_slot: dict[int, int] = field(default_factory=dict)  # day -> slot.idx


@dataclass
class Teacher:
    id: str
    name: str
    code: str
    stages: list[str]
    subjects: set[str]
    target: int
    max_load: int
    daily_max: int
    daily_min: int
    workdays: set[int]
    can_duty: bool
    max_duties: int
    duty_stage_override: str | None
    allow_overload: bool
    unavailable: list[tuple[int, int, int, bool, str]]  # day, start, end, hard, reason
    prefs: list[dict]


@dataclass
class Requirement:
    id: str
    classroom: str
    subject: str
    stage: str
    weekly: int
    doubles: int
    teacher: str | None          # المعلم المثبت
    candidates: list[str]        # المرشحون عند عدم التثبيت
    rooms: list[str]             # الغرف المؤهلة (فارغة = فصل الطلاب)
    needs_room: bool


@dataclass
class Classroom:
    id: str
    name: str
    stage: str
    grade: int
    homeroom: str | None


@dataclass
class Subject:
    id: str
    code: str
    name: str
    stage: str
    max_per_day: int
    allow_last: bool
    room_type: str | None


@dataclass
class DutySlot:
    key: str            # requirement_id|day
    requirement: str
    location: str
    location_name: str
    period_name: str
    kind: str
    stage: str
    day: int
    start: int
    end: int
    needed: int
    weekly: bool
    free_before: int | None
    free_after: int | None
    eligible: list[str]
    excluded: set[str]


@dataclass
class Rule:
    code: str
    hard: bool
    enabled: bool
    weight: int
    params: dict


@dataclass
class Problem:
    stages: dict[str, Stage]
    slots: list[Slot]
    teachers: dict[str, Teacher]
    classrooms: dict[str, Classroom]
    subjects: dict[str, Subject]
    requirements: list[Requirement]
    rooms: dict[str, dict]
    duties: list[DutySlot]
    rules: dict[str, Rule]
    duty_stage: dict[str, str | None]          # teacher -> مرحلة المناوبة
    duty_stage_ties: list[str]                 # معلمون متعادلون يحتاجون اختيارًا يدويًا
    warnings: list[dict] = field(default_factory=list)

    # ------------------------------------------------------------ helpers
    def rule(self, code: str) -> Rule:
        return self.rules.get(code) or Rule(code, False, True, 0, {})

    def on(self, code: str) -> bool:
        r = self.rules.get(code)
        return True if r is None else r.enabled

    def teacher_slots(self, t: str) -> list[Slot]:
        st = set(self.teachers[t].stages)
        return [s for s in self.slots if s.stage in st]

    def conflict(self, a: Slot, b: Slot) -> bool:
        """تعارض زمني لمعلم بين خانتين، مع وقت الانتقال بين المراحل"""
        if a.idx == b.idx:
            return True
        if a.day != b.day or a.stage == b.stage:
            return False
        gap = max(self.stages[a.stage].transition, self.stages[b.stage].transition)
        return a.overlaps(b.start, b.end, gap)


def _active_periods(rows: list[dict], profile_id: str, day: int) -> list[dict]:
    mine = [p for p in rows if p["timing_profile_id"] == profile_id]
    specific = [p for p in mine if p.get("weekday") == day]
    return sorted(specific or [p for p in mine if p.get("weekday") is None], key=lambda p: p["seq"])


def build_problem(T: dict[str, list[dict]], stage_ids: list[str] | None = None) -> Problem:
    g = lambda name: T.get(name) or []  # noqa: E731
    stages_rows = [s for s in g("stages") if s.get("is_active", True) and (not stage_ids or s["id"] in stage_ids)]
    stages_rows.sort(key=lambda s: s.get("sort_order", 0))
    stage_set = {s["id"] for s in stages_rows}

    # ----- المراحل والخانات
    stages: dict[str, Stage] = {}
    slots: list[Slot] = []
    for s in stages_rows:
        days = sorted(d["weekday"] for d in g("stage_days") if d["stage_id"] == s["id"] and d.get("is_active", True))
        st = Stage(s["id"], s["name"], s.get("code", ""), int(s.get("transition_minutes") or 0), days)
        prof = next((p for p in g("timing_profiles") if p["stage_id"] == s["id"] and p.get("is_default")), None)
        if prof is None:
            raise ValueError(f"لا يوجد توقيت افتراضي للمرحلة «{s['name']}»")
        for d in days:
            ps = _active_periods(g("periods"), prof["id"], d)
            day_slots: list[Slot] = []
            prev: Slot | None = None
            prev_seq_kind = None
            for p in ps:
                if p["kind"] == "lesson":
                    sl = Slot(len(slots), s["id"], d, int(p["period_no"]), int(p["seq"]), to_min(p["start_time"]), to_min(p["end_time"]))
                    slots.append(sl)
                    day_slots.append(sl)
                    if prev is not None and prev_seq_kind == "lesson":
                        st.adjacent[prev.idx] = sl.idx
                    prev = sl
                prev_seq_kind = p["kind"]
            st.by_day[d] = day_slots
            if day_slots:
                st.last_slot[d] = day_slots[-1].idx
        st.slots = [x for x in slots if x.stage == s["id"]]
        stages[s["id"]] = st

    # ----- المواد والفصول
    subjects = {
        r["id"]: Subject(r["id"], r["code"], r["name"], r["stage_id"], int(r.get("max_per_day") or 2),
                         bool(r.get("allow_last_period", True)), r.get("required_room_type"))
        for r in g("subjects") if r["stage_id"] in stage_set
    }
    classrooms = {
        r["id"]: Classroom(r["id"], r["name"], r["stage_id"], int(r.get("grade") or 0), r.get("homeroom_teacher_id"))
        for r in sorted(g("classrooms"), key=lambda c: (c.get("grade", 0), c.get("sort_order", 0)))
        if r["stage_id"] in stage_set
    }

    # ----- المعلمون
    t_stages: dict[str, list[str]] = defaultdict(list)
    for a in g("teacher_stage_assignments"):
        t_stages[a["teacher_id"]].append(a["stage_id"])
    t_subj: dict[str, set[str]] = defaultdict(set)
    for a in g("teacher_subjects"):
        t_subj[a["teacher_id"]].add(a["subject_id"])
    unavail: dict[str, list] = defaultdict(list)
    for a in g("teacher_availability"):
        unavail[a["teacher_id"]].append((int(a["weekday"]), to_min(a["start_time"]), to_min(a["end_time"]), bool(a.get("is_hard", True)), a.get("reason") or ""))
    prefs: dict[str, list] = defaultdict(list)
    for p in g("teacher_preferences"):
        prefs[p["teacher_id"]].append(p)

    teachers: dict[str, Teacher] = {}
    for r in g("teachers"):
        if not r.get("is_active", True):
            continue
        sts = [x for x in t_stages[r["id"]] if x in stage_set]
        if not sts:
            continue
        sts.sort(key=lambda x: list(stages).index(x))
        teachers[r["id"]] = Teacher(
            r["id"], r["full_name"], r.get("employee_code", ""), sts, t_subj[r["id"]],
            int(r.get("weekly_load_target", 24)), int(r.get("weekly_load_max", r.get("weekly_load_target", 24))),
            int(r.get("daily_max", 7)), int(r.get("daily_min", 0)),
            set(int(d) for d in (r.get("workdays") or [0, 1, 2, 3, 4])),
            bool(r.get("can_do_duty", True)), int(r.get("max_duties_per_week", 3)),
            r.get("duty_stage_override_id"), bool(r.get("allow_overload", False)),
            unavail[r["id"]], prefs[r["id"]],
        )

    # ----- الغرف
    rooms = {r["id"]: r for r in g("rooms") if r.get("is_active", True)}

    def eligible_rooms(subject: Subject) -> list[str]:
        if not subject.room_type:
            return []
        return sorted(rid for rid, r in rooms.items() if r["room_type"] == subject.room_type
                      and (not r.get("stage_ids") or subject.stage in r["stage_ids"]))

    # ----- الاحتياجات
    reqs: list[Requirement] = []
    for r in g("class_subject_requirements"):
        c = classrooms.get(r["classroom_id"])
        sub = subjects.get(r["subject_id"])
        if c is None or sub is None or int(r["weekly_periods"]) <= 0:
            continue
        fixed = r.get("teacher_id") if r.get("teacher_id") in teachers else None
        cands = [] if fixed else sorted(t for t, tt in teachers.items() if sub.id in tt.subjects and c.stage in tt.stages)
        reqs.append(Requirement(r["id"], c.id, sub.id, c.stage, int(r["weekly_periods"]), int(r.get("double_periods") or 0),
                                fixed, cands, eligible_rooms(sub), bool(sub.room_type)))
    order = {cid: i for i, cid in enumerate(classrooms)}
    reqs.sort(key=lambda q: (order[q.classroom], q.subject))

    # ----- مرحلة المناوبة لكل معلم: المرحلة ذات النصاب الأعلى، أو اختيار يدوي
    load_by_stage: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for q in reqs:
        if q.teacher:
            load_by_stage[q.teacher][q.stage] += q.weekly
    duty_stage: dict[str, str | None] = {}
    ties: list[str] = []
    for t, tt in teachers.items():
        if tt.duty_stage_override and tt.duty_stage_override in stage_set:
            duty_stage[t] = tt.duty_stage_override
            continue
        loads = load_by_stage.get(t, {})
        if not loads:
            duty_stage[t] = tt.stages[0] if len(tt.stages) == 1 else None
            if len(tt.stages) > 1:
                ties.append(t)
            continue
        best = max(loads.values())
        top = [s for s in tt.stages if loads.get(s, 0) == best]
        duty_stage[t] = top[0]
        if len(top) > 1:
            ties.append(t)

    # ----- المناوبات
    locs = {l["id"]: l for l in g("duty_locations")}
    dps = {p["id"]: p for p in g("duty_periods")}
    duties: list[DutySlot] = []
    for dr in g("duty_requirements"):
        loc, per = locs.get(dr["duty_location_id"]), dps.get(dr["duty_period_id"])
        if not loc or not per or per["stage_id"] not in stage_set or not loc.get("is_active", True):
            continue
        for d in dr.get("weekdays") or [0, 1, 2, 3, 4]:
            if d not in stages[per["stage_id"]].days:
                continue
            duties.append(DutySlot(
                f"{dr['id']}|{d}", dr["id"], loc["id"], loc["name"], per["name"], per["kind"], per["stage_id"], int(d),
                to_min(per["start_time"]) - int(per.get("report_minutes_before") or 0), to_min(per["end_time"]),
                int(dr.get("teachers_needed") or 1), dr.get("frequency") == "weekly",
                dr.get("require_free_period_before"), dr.get("require_free_period_after"),
                list(dr.get("eligible_teacher_ids") or []), set(dr.get("excluded_teacher_ids") or []),
            ))

    rules = {r["code"]: Rule(r["code"], bool(r["is_hard"]), bool(r.get("is_enabled", True)), int(r.get("weight") or 0), r.get("params") or {})
             for r in g("scheduling_rules")}

    return Problem(stages, slots, teachers, classrooms, subjects, reqs, rooms, duties, rules, duty_stage, ties)


def time_cliques(p: Problem, slots: list[Slot], gap_fn=None) -> list[list[int]]:
    """المجموعات العظمى من الخانات المتعارضة زمنيًا (لكل يوم) — للمعلم المشترك والغرف"""
    gap_fn = gap_fn or p.conflict
    out: list[list[int]] = []
    by_day: dict[int, list[Slot]] = defaultdict(list)
    for s in slots:
        by_day[s.day].append(s)
    for day_slots in by_day.values():
        adj = {s.idx: {o.idx for o in day_slots if o.idx != s.idx and gap_fn(s, o)} for s in day_slots}
        # Bron–Kerbosch (الرسم صغير: ≤ 30 خانة في اليوم)
        def bk(r: set[int], cand: set[int], excl: set[int]) -> None:
            if not cand and not excl:
                out.append(sorted(r))
                return
            pivot = max(cand | excl, key=lambda v: len(adj[v] & cand))
            for v in list(cand - adj[pivot]):
                bk(r | {v}, cand & adj[v], excl & adj[v])
                cand = cand - {v}
                excl = excl | {v}
        bk(set(), set(adj), set())
    return out


def overlap_pairs(items: list[tuple[str, int, int, int]]) -> list[tuple[str, str]]:
    """أزواج متداخلة من (key, day, start, end)"""
    return [(a[0], b[0]) for a, b in combinations(items, 2) if a[1] == b[1] and a[2] < b[3] and b[2] < a[3]]
