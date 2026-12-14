"""الفحص المسبق: فحوص سعة سريعة تكشف استحالة واضحة برسالة عربية مباشرة قبل تشغيل المحرك."""
from __future__ import annotations

from collections import defaultdict

from .model import WEEKDAY_NAMES, Problem


def issue(severity: str, code: str, message: str, suggestion: str = "", **details) -> dict:
    return {"severity": severity, "code": code, "message": message, "suggestion": suggestion, "details": details}


def teacher_free_slots(p: Problem, t: str) -> int:
    """عدد الخانات التي يمكن أن يُدرّس فيها المعلم (أيام عمله، دون أوقات عدم التوفر الإلزامية، وخانة واحدة لكل وقت متعارض)"""
    tt = p.teachers[t]
    usable = [s for s in p.teacher_slots(t) if s.day in tt.workdays
              and not any(d == s.day and h and s.overlaps(a, b) for d, a, b, h, _ in tt.unavailable)]
    # المعلم المشترك: خانتان متعارضتان زمنيًا لا تُحسبان مرتين (تقريب جشع)
    usable.sort(key=lambda s: (s.day, s.start))
    taken: list = []
    for s in usable:
        if not any(p.conflict(s, o) for o in taken):
            taken.append(s)
    per_day = defaultdict(int)
    for s in taken:
        per_day[s.day] += 1
    return sum(min(n, tt.daily_max) for n in per_day.values())


def preflight(p: Problem) -> list[dict]:
    out: list[dict] = []
    T, C, S = p.teachers, p.classrooms, p.subjects

    if not p.slots:
        out.append(issue("hard", "no_slots", "لا توجد خانات حصص في المراحل المختارة", "أضف أوقات الحصص للتوقيت الافتراضي لكل مرحلة"))
        return out

    # 1) سعة الفصل
    need = defaultdict(int)
    for q in p.requirements:
        need[q.classroom] += q.weekly
    for cid, c in C.items():
        avail = len(p.stages[c.stage].slots)
        if need[cid] > avail:
            out.append(issue("hard", "class_over_capacity",
                             f"الفصل {c.name} يحتاج {need[cid]} حصة أسبوعيًا والمتاح {avail} خانة فقط",
                             f"قلّل حصص بعض مواد {c.name} بمقدار {need[cid] - avail}، أو أضف حصصًا في توقيت المرحلة",
                             classroom_ids=[cid]))
        elif need[cid] < avail:
            out.append(issue("info", "class_free_slots", f"الفصل {c.name}: {avail - need[cid]} خانة ستبقى فارغة ({need[cid]} من {avail})",
                             "", classroom_ids=[cid]))

    # 2) احتياج بلا معلم
    for q in p.requirements:
        if not q.teacher and not q.candidates:
            out.append(issue("hard", "no_qualified_teacher",
                             f"مادة {S[q.subject].name} في {C[q.classroom].name} غير مسندة ولا يوجد معلم مؤهل لها في المرحلة",
                             "أسند المادة لمعلم، أو أضفها إلى مؤهلات معلم مرتبط بالمرحلة", classroom_ids=[q.classroom], subject_ids=[q.subject]))

    # 3) النصاب والسعة الزمنية لكل معلم (للمثبت)
    load = defaultdict(int)
    for q in p.requirements:
        if q.teacher:
            load[q.teacher] += q.weekly
    for t, tt in T.items():
        if load[t] > tt.max_load and not tt.allow_overload and p.on("teacher_max_load"):
            out.append(issue("hard", "teacher_over_max", f"نصاب {tt.name} المسند {load[t]} حصة ويتجاوز الحد الأعلى {tt.max_load}",
                             "انقل بعض حصصه لمعلم آخر، أو ارفع الحد الأعلى، أو فعّل «موافقة إدارية بتجاوز النصاب»", teacher_ids=[t]))
        free = teacher_free_slots(p, t)
        if load[t] > free:
            out.append(issue("hard", "teacher_no_time", f"{tt.name} مسند له {load[t]} حصة ولا يتسع وقته إلا لـ {free} (أيام العمل، الحد اليومي {tt.daily_max}، عدم التوفر)",
                             "ارفع الحد اليومي، أو خفف أوقات عدم التوفر، أو أضف يوم عمل، أو انقل بعض حصصه", teacher_ids=[t]))
        if tt.daily_min * len(tt.workdays) > max(load[t], 0) and load[t] > 0 and p.on("teacher_daily_max"):
            out.append(issue("hard", "teacher_daily_min", f"الحد الأدنى اليومي لـ {tt.name} ({tt.daily_min}) × {len(tt.workdays)} أيام أكبر من نصابه {load[t]}",
                             "خفّض الحد الأدنى اليومي", teacher_ids=[t]))
        if load[t] and load[t] < tt.target:
            out.append(issue("soft", "teacher_under_target", f"نصاب {tt.name} المسند {load[t]} أقل من المستهدف {tt.target}", "", teacher_ids=[t]))

    # 4) المادة: الحد اليومي والمتصلة والحصة الأخيرة
    for q in p.requirements:
        sub, c = S[q.subject], C[q.classroom]
        st = p.stages[q.stage]
        days = len(st.days)
        if p.on("subject_max_per_day") and q.weekly > days * sub.max_per_day:
            out.append(issue("hard", "subject_per_day", f"{sub.name} في {c.name}: {q.weekly} حصص والحد اليومي {sub.max_per_day} × {days} أيام لا يكفي",
                             f"ارفع الحد اليومي لمادة {sub.name}", subject_ids=[sub.id], classroom_ids=[c.id]))
        if q.doubles:
            if q.doubles * 2 > q.weekly:
                out.append(issue("hard", "doubles_too_many", f"{sub.name} في {c.name}: الحصص المتصلة أكثر من نصف الحصص", "", subject_ids=[sub.id]))
            if p.on("subject_max_per_day") and sub.max_per_day < 2:
                out.append(issue("hard", "doubles_vs_daily", f"{sub.name}: مطلوب حصص متصلة والحد اليومي {sub.max_per_day}", "اجعل الحد اليومي 2 على الأقل", subject_ids=[sub.id]))
            pairs_days = sum(1 for d in st.days if any(s.idx in st.adjacent for s in st.by_day.get(d, [])))
            if q.doubles > pairs_days:
                out.append(issue("hard", "doubles_no_room", f"{sub.name} في {c.name}: {q.doubles} حصص متصلة ولا توجد إلا {pairs_days} أيام بها حصتان متجاورتان",
                                 "", subject_ids=[sub.id]))
        if not sub.allow_last:
            usable = len(st.slots) - len(st.last_slot)
            if q.weekly > usable:
                out.append(issue("hard", "no_last_period", f"{sub.name} لا تُوضع في الحصة الأخيرة ولا تكفي الخانات الأخرى", "", subject_ids=[sub.id]))

    # 5) الغرف — السعة الفعلية لغرفة مشتركة بين مرحلتين = أكبر عدد من الخانات غير المتداخلة زمنيًا
    by_set: dict[tuple, int] = defaultdict(int)
    stages_of: dict[tuple, set] = defaultdict(set)
    for q in p.requirements:
        if q.needs_room:
            if not q.rooms:
                out.append(issue("hard", "no_room", f"{S[q.subject].name} تتطلب غرفة من نوع «{S[q.subject].room_type}» ولا توجد غرفة متاحة لمرحلتها",
                                 "أضف الغرفة من صفحة الغرف والمرافق، أو ألغِ اشتراط الغرفة للمادة", subject_ids=[q.subject]))
            else:
                by_set[tuple(q.rooms)] += q.weekly
                stages_of[tuple(q.rooms)].add(q.stage)
    for rs, n in by_set.items():
        cap = len(rs) * disjoint_slots(p, stages_of[rs])
        if n > cap:
            names = "، ".join(p.rooms[r]["name"] for r in rs)
            out.append(issue("hard", "room_over_capacity", f"الحصص التي تحتاج ({names}) عددها {n} أسبوعيًا وسعتها {cap} فقط",
                             "أضف غرفة مماثلة، أو قلّل الحصص التي تحتاجها", room_ids=list(rs)))

    # 6) المناوبات
    if p.duties:
        for t in p.duty_stage_ties:
            out.append(issue("soft", "duty_stage_tie", f"{T[t].name} متساوي النصاب في المرحلتين؛ نُسبت مناوباته إلى {p.stages[p.duty_stage[t]].name if p.duty_stage.get(t) else '—'}",
                             "اختر «مرحلة المناوبة» يدويًا من بيانات المعلم", teacher_ids=[t]))
        need_stage = defaultdict(int)
        for d in p.duties:
            need_stage[d.stage] += d.needed if not d.weekly else 0
        weekly_need = defaultdict(int)
        for d in p.duties:
            if d.weekly:
                weekly_need[(d.requirement, d.stage)] = d.needed
        for (_, st), n in weekly_need.items():
            need_stage[st] += n
        for st, n in need_stage.items():
            pool = [t for t, tt in T.items() if tt.can_duty and p.duty_stage.get(t) == st]
            cap = sum(T[t].max_duties for t in pool)
            if n > cap:
                out.append(issue("hard", "duty_capacity", f"مناوبات {p.stages[st].name} المطلوبة {n} أسبوعيًا وطاقة المعلمين ({len(pool)} معلمًا) {cap} فقط",
                                 "ارفع «الحد الأعلى للمناوبات» لبعض المعلمين، أو قلل عدد المناوبين في بعض المواقع"))
        for d in p.duties:
            el = [t for t in eligible_for_duty(p, d)]
            if len(el) < d.needed:
                out.append(issue("hard", "duty_no_eligible", f"مناوبة {d.location_name} ({d.period_name}) يوم {WEEKDAY_NAMES[d.day]} تحتاج {d.needed} ولا يصلح لها إلا {len(el)}",
                                 "راجع المستثنين وأيام العمل وأوقات عدم التوفر"))
    return out


def disjoint_slots(p: Problem, stages: set) -> int:
    """أكبر عدد من الخانات غير المتداخلة زمنيًا (جدولة فترات: الأبكر انتهاءً أولًا — حل دقيق)"""
    total = 0
    by_day = defaultdict(list)
    for s in p.slots:
        if s.stage in stages:
            by_day[s.day].append(s)
    for ss in by_day.values():
        end = -1
        for s in sorted(ss, key=lambda s: s.end):
            if s.start >= end:
                total += 1
                end = s.end
    return total


def eligible_for_duty(p: Problem, d) -> list[str]:
    out = []
    for t, tt in p.teachers.items():
        if not tt.can_duty or tt.max_duties <= 0 or p.duty_stage.get(t) != d.stage:
            continue
        if t in d.excluded or (d.eligible and t not in d.eligible):
            continue
        if d.day not in tt.workdays:
            continue
        if any(dd == d.day and h and a < d.end and d.start < b for dd, a, b, h, _ in tt.unavailable):
            continue
        out.append(t)
    return out
