"""مدقق مستقل: يعيد فحص كل القيود الإلزامية على جدول ناتج دون الاعتماد على نموذج CP-SAT.

يُستخدم قبل حفظ أي جدول، وفي الاختبارات العشوائية، ولفحص التعديلات اليدوية لاحقًا.
"""
from __future__ import annotations

from collections import Counter, defaultdict

from .model import WEEKDAY_NAMES, Problem, Slot
from .preflight import eligible_for_duty


def _v(code: str, message: str, **details) -> dict:
    return {"code": code, "message": message, "details": details}


def validate(p: Problem, sol: dict) -> list[dict]:
    out: list[dict] = []
    T, C, S = p.teachers, p.classrooms, p.subjects
    slot_at: dict[tuple[str, int, int], Slot] = {(s.stage, s.day, s.period): s for s in p.slots}
    req = {q.id: q for q in p.requirements}
    entries = sol.get("entries", [])

    def slot(e) -> Slot | None:
        return slot_at.get((C[e["classroom_id"]].stage, e["weekday"], e["period_no"]))

    # الخانة موجودة
    placed = []
    for e in entries:
        s = slot(e)
        if s is None:
            out.append(_v("bad_slot", f"حصة في خانة غير موجودة: {C[e['classroom_id']].name} {WEEKDAY_NAMES[e['weekday']]} ح{e['period_no']}",
                          classroom_ids=[e["classroom_id"]]))
        else:
            placed.append((e, s))

    # 1) الفصل: حصة واحدة في الخانة
    cnt = Counter((e["classroom_id"], s.idx) for e, s in placed)
    for (cid, si), n in cnt.items():
        if n > 1 and p.on("class_no_overlap"):
            s = p.slots[si]
            out.append(_v("class_overlap", f"الفصل {C[cid].name} عنده {n} حصص يوم {WEEKDAY_NAMES[s.day]} ح{s.period}", classroom_ids=[cid]))

    # 2) عدد الحصص لكل احتياج
    per_req = Counter((e["classroom_id"], e["subject_id"]) for e, _ in placed)
    for q in p.requirements:
        n = per_req.get((q.classroom, q.subject), 0)
        if n != q.weekly:
            out.append(_v("weekly_count", f"{S[q.subject].name} في {C[q.classroom].name}: {n} حصص بدل {q.weekly}",
                          classroom_ids=[q.classroom], subject_ids=[q.subject]))

    # 3) أهلية المعلم والإسناد
    teacher_req: dict[str, set] = defaultdict(set)
    for e, s in placed:
        q = next((q for q in p.requirements if q.classroom == e["classroom_id"] and q.subject == e["subject_id"]), None)
        t = e.get("teacher_id")
        if q is None:
            out.append(_v("unknown_requirement", f"حصة لمادة غير مقررة على {C[e['classroom_id']].name}", classroom_ids=[e["classroom_id"]]))
            continue
        if t is None:
            out.append(_v("no_teacher", f"حصة {S[q.subject].name} في {C[q.classroom].name} بلا معلم", classroom_ids=[q.classroom]))
            continue
        if q.teacher and t != q.teacher:
            out.append(_v("wrong_teacher", f"حصة {S[q.subject].name} في {C[q.classroom].name} لغير معلمها المسند", teacher_ids=[t]))
        if not q.teacher and p.on("teacher_qualified") and (t not in T or q.subject not in T[t].subjects or q.stage not in T[t].stages):
            out.append(_v("not_qualified", f"{T[t].name if t in T else t} غير مؤهل لـ {S[q.subject].name}", teacher_ids=[t]))
        teacher_req[q.id].add(t)
    for rid, ts in teacher_req.items():
        if len(ts) > 1:
            q = req[rid]
            out.append(_v("split_teacher", f"{S[q.subject].name} في {C[q.classroom].name} موزعة على أكثر من معلم", teacher_ids=list(ts)))

    # 4) تعارض المعلم (بالوقت الفعلي، عبر المراحل)
    by_teacher: dict[str, list[Slot]] = defaultdict(list)
    for e, s in placed:
        if e.get("teacher_id"):
            by_teacher[e["teacher_id"]].append(s)
    for t, ss in by_teacher.items():
        tt = T.get(t)
        if tt is None:
            continue
        ss.sort(key=lambda s: (s.day, s.start))
        for i in range(len(ss)):
            for j in range(i + 1, len(ss)):
                if ss[j].day != ss[i].day:
                    break
                if p.conflict(ss[i], ss[j]) and p.on("teacher_no_overlap"):
                    a, b = ss[i], ss[j]
                    out.append(_v("teacher_overlap", f"تعارض {tt.name} يوم {WEEKDAY_NAMES[a.day]}: ح{a.period} ({p.stages[a.stage].name}) مع ح{b.period} ({p.stages[b.stage].name})",
                                  teacher_ids=[t]))
        # أيام العمل وعدم التوفر
        for s in ss:
            if s.day not in tt.workdays:
                out.append(_v("workday", f"{tt.name} عنده حصة يوم {WEEKDAY_NAMES[s.day]} وليس من أيام عمله", teacher_ids=[t]))
            for d, a, b, hard, _ in tt.unavailable:
                if hard and d == s.day and s.overlaps(a, b) and p.on("teacher_availability"):
                    out.append(_v("unavailable", f"{tt.name} غير متاح يوم {WEEKDAY_NAMES[s.day]} ح{s.period}", teacher_ids=[t]))
        # الحد اليومي والنصاب
        per_day = Counter(s.day for s in ss)
        if p.on("teacher_daily_max"):
            for d, n in per_day.items():
                if n > tt.daily_max:
                    out.append(_v("daily_max", f"{tt.name}: {n} حصص يوم {WEEKDAY_NAMES[d]} والحد {tt.daily_max}", teacher_ids=[t]))
            if tt.daily_min:
                for d in tt.workdays:
                    if per_day.get(d, 0) < tt.daily_min and any(s.stage for s in ss):
                        out.append(_v("daily_min", f"{tt.name}: {per_day.get(d, 0)} حصص يوم {WEEKDAY_NAMES[d]} والحد الأدنى {tt.daily_min}", teacher_ids=[t]))
        if len(ss) > tt.max_load and not tt.allow_overload and p.on("teacher_max_load"):
            out.append(_v("max_load", f"نصاب {tt.name} {len(ss)} يتجاوز الحد {tt.max_load}", teacher_ids=[t]))

    # 5) الحد اليومي للمادة، الحصة الأخيرة، المتصلة
    per_day_subj = Counter((e["classroom_id"], e["subject_id"], s.day) for e, s in placed)
    for (cid, sid, d), n in per_day_subj.items():
        q = next((q for q in p.requirements if q.classroom == cid and q.subject == sid), None)
        cap = S[sid].max_per_day if p.on("subject_max_per_day") else 99
        if q and q.doubles:
            cap = max(cap, 2)
        if n > cap:
            out.append(_v("subject_per_day", f"{S[sid].name} في {C[cid].name}: {n} حصص يوم {WEEKDAY_NAMES[d]}", classroom_ids=[cid]))
    for e, s in placed:
        sub = S[e["subject_id"]]
        if not sub.allow_last and p.stages[s.stage].last_slot.get(s.day) == s.idx:
            out.append(_v("last_period", f"{sub.name} في الحصة الأخيرة ({C[e['classroom_id']].name} {WEEKDAY_NAMES[s.day]})", classroom_ids=[e["classroom_id"]]))
    if p.on("double_periods"):
        for q in p.requirements:
            if not q.doubles:
                continue
            st = p.stages[q.stage]
            mine = {s.idx for e, s in placed if e["classroom_id"] == q.classroom and e["subject_id"] == q.subject}
            blocks = Counter()
            for e, s in placed:
                if e["classroom_id"] == q.classroom and e["subject_id"] == q.subject and e.get("block"):
                    blocks[e["block"]] += 1
            good = 0
            for blk, n in blocks.items():
                sl = sorted(s.idx for e, s in placed if e.get("block") == blk)
                if n == 2 and st.adjacent.get(sl[0]) == sl[1]:
                    good += 1
                else:
                    out.append(_v("double_broken", f"حصة متصلة غير صحيحة لـ {S[q.subject].name} في {C[q.classroom].name}", classroom_ids=[q.classroom]))
            if good != q.doubles:
                out.append(_v("double_count", f"{S[q.subject].name} في {C[q.classroom].name}: {good} حصص متصلة بدل {q.doubles}",
                              classroom_ids=[q.classroom], subject_ids=[q.subject]))
            # لا يوم فيه حصتان غير متصلتين
            for d in st.days:
                day = sorted(i for i in mine if p.slots[i].day == d)
                if len(day) == 2 and st.adjacent.get(day[0]) != day[1]:
                    out.append(_v("double_split", f"{S[q.subject].name} في {C[q.classroom].name} مرتين غير متصلتين يوم {WEEKDAY_NAMES[d]}",
                                  classroom_ids=[q.classroom]))

    # 6) الغرف
    room_use: dict[str, list[Slot]] = defaultdict(list)
    for e, s in placed:
        q = next((q for q in p.requirements if q.classroom == e["classroom_id"] and q.subject == e["subject_id"]), None)
        if q and q.needs_room:
            if e.get("room_id") not in q.rooms:
                out.append(_v("room_missing", f"حصة {S[q.subject].name} في {C[q.classroom].name} بلا غرفة مناسبة", classroom_ids=[q.classroom]))
            else:
                room_use[e["room_id"]].append(s)
    if p.on("room_no_overlap"):
        for r, ss in room_use.items():
            for i in range(len(ss)):
                for j in range(i + 1, len(ss)):
                    a, b = ss[i], ss[j]
                    if a.idx == b.idx or (a.day == b.day and a.overlaps(b.start, b.end)):
                        out.append(_v("room_overlap", f"{p.rooms[r]['name']} محجوزة لحصتين يوم {WEEKDAY_NAMES[a.day]}", room_ids=[r]))

    # 7) المناوبات
    duties = sol.get("duties", [])
    by_key: dict[str, list[str]] = defaultdict(list)
    for a in duties:
        by_key[f"{a['duty_requirement_id']}|{a['weekday']}"].append(a["teacher_id"])
    teacher_duties: dict[str, list] = defaultdict(list)
    weekly_seen: dict[str, set] = defaultdict(set)
    for d in p.duties:
        ts = by_key.get(d.key, [])
        if len(ts) != d.needed:
            out.append(_v("duty_count", f"مناوبة {d.location_name} يوم {WEEKDAY_NAMES[d.day]}: {len(ts)} من {d.needed}", duty_requirement_ids=[d.requirement]))
        el = set(eligible_for_duty(p, d))
        for t in ts:
            if t not in el:
                out.append(_v("duty_not_eligible", f"{T[t].name if t in T else t} غير مؤهل لمناوبة {d.location_name}", teacher_ids=[t]))
            teacher_duties[t].append(d)
            if d.weekly:
                weekly_seen[d.requirement].add(t)
    for t, ds in teacher_duties.items():
        tt = T.get(t)
        if tt is None:
            continue
        weekly_counted = set()
        n = 0
        for d in ds:
            if d.weekly:
                if d.requirement in weekly_counted:
                    continue
                weekly_counted.add(d.requirement)
            n += 1
        if n > tt.max_duties:
            out.append(_v("max_duties", f"{tt.name}: {n} مناوبات والحد {tt.max_duties}", teacher_ids=[t]))
        lessons = by_teacher.get(t, [])
        for i, d in enumerate(ds):
            st = p.stages[d.stage]
            for s in lessons:
                gap = 0 if s.stage == d.stage else max(st.transition, p.stages[s.stage].transition)
                if s.day == d.day and s.overlaps(d.start, d.end, gap) and p.on("duty_no_overlap"):
                    out.append(_v("duty_lesson_overlap", f"{tt.name}: مناوبة {d.location_name} تتعارض مع حصته يوم {WEEKDAY_NAMES[d.day]} ح{s.period}", teacher_ids=[t]))
                for pn in (d.free_before, d.free_after):
                    if pn and p.on("duty_requires_free_adjacent"):
                        ref = next((x for x in st.by_day.get(d.day, []) if x.period == pn), None)
                        if ref is not None and s.day == d.day and (s.idx == ref.idx or p.conflict(s, ref)):
                            out.append(_v("duty_not_free", f"{tt.name} مناوب {d.location_name} يوم {WEEKDAY_NAMES[d.day]} وليس متفرغًا في ح{pn}", teacher_ids=[t]))
            for d2 in ds[i + 1:]:
                if d2.key != d.key and d.day == d2.day and d.start < d2.end and d2.start < d.end and p.on("duty_no_overlap"):
                    out.append(_v("duty_overlap", f"{tt.name}: مناوبتان في وقت واحد يوم {WEEKDAY_NAMES[d.day]}", teacher_ids=[t]))
    for rid, ts in weekly_seen.items():
        need = next(d.needed for d in p.duties if d.requirement == rid)
        if len(ts) > need:
            out.append(_v("weekly_duty_split", "مناوبة أسبوعية موزعة على معلمين مختلفين خلال الأسبوع", duty_requirement_ids=[rid]))
    return out
