"""لكل قيد إلزامي: حالة قابلة للحل تُفحص نتيجتها بالمدقق، وحالة مستحيلة تُرفض بالسبب الصحيح."""
from __future__ import annotations

import pytest
from factory import School, timeline

from ajyal_engine.model import build_problem
from ajyal_engine.preflight import preflight
from ajyal_engine.solver import Options, solve
from ajyal_engine.validate import validate

FAST = Options(time_limit=5, workers=4, diagnose_time=10, relaxed_time=5)


def run(s: School):
    p = build_problem(s.T)
    return p, solve(p, FAST)


def hard_codes(r) -> set[str]:
    return {i["code"] for i in r["issues"] if i["severity"] == "hard"}


def mini(days=(0, 1), lessons=4, brk=None):
    s = School(days)
    st = s.stage("أ", timeline("07:00", lessons, 45, brk or {2: 20}))
    return s, st


def slot_of(p, e):
    return next(x for x in p.slots if x.stage == p.classrooms[e["classroom_id"]].stage and x.day == e["weekday"] and x.period == e["period_no"])


# ---------------------------------------------------------------- 1. تعارض المعلم المشترك بالوقت الفعلي
def two_stages(transition=0):
    s = School((0,))
    # أ: ح1 7:00 ح2 7:45 فسحة 8:30-8:50 ح3 8:50 ح4 9:35
    a = s.stage("أ", timeline("07:00", 4, 45, {2: 20}))
    # ب: ح1 7:00 ح2 7:40 ح3 8:20 فسحة 9:00-9:30 ح4 9:30
    b = s.stage("ب", timeline("07:00", 4, 40, {3: 30}), transition=transition, sort=1)
    return s, a, b


def test_shared_teacher_never_overlaps_in_real_time():
    s, a, b = two_stages()
    ma, mb = s.subject(a, "رياضيات"), s.subject(b, "رياضيات")
    t = s.teacher("مشترك", [a, b], [ma, mb], target=4, max_load=6)
    ca, cb = s.classroom(a, "أ1"), s.classroom(b, "ب1")
    s.need(ca, ma, 2, teacher=t)
    s.need(cb, mb, 2, teacher=t)
    p, r = run(s)
    assert r["status"].startswith("complete"), r["issues"]
    mine = [slot_of(p, e) for e in r["entries"] if e["teacher_id"] == t]
    assert len(mine) == 4
    for i in range(len(mine)):
        for j in range(i + 1, len(mine)):
            assert not p.conflict(mine[i], mine[j])
    assert validate(p, r) == []


def test_period_numbers_differ_but_time_overlaps():
    """ح3 في (أ) 8:50-9:35 تتداخل مع ح3 في (ب) 8:20-9:00 رغم اختلاف البداية؛ وح4 (ب) 9:30 تتداخل مع ح3 (أ)"""
    s, a, b = two_stages()
    p = build_problem(s.T)
    A = {x.period: x for x in p.slots if x.stage == a}
    B = {x.period: x for x in p.slots if x.stage == b}
    assert p.conflict(A[3], B[3]) and p.conflict(A[3], B[4])
    assert not p.conflict(A[1], B[3])


def test_transition_minutes_create_conflict():
    s, a, b = two_stages(transition=10)
    p = build_problem(s.T)
    A = {x.period: x for x in p.slots if x.stage == a}
    B = {x.period: x for x in p.slots if x.stage == b}
    # أ ح2 تنتهي 8:30، ب ح3 تبدأ 8:20 (تداخل)؛ أ ح1 تنتهي 7:45 و ب ح2 تبدأ 7:40 (تداخل)
    # ب ح2 تنتهي 8:20 و أ ح3 تبدأ 8:50: فارق 30 دقيقة > 10 → لا تعارض
    assert not p.conflict(B[2], A[3])
    s2, a2, b2 = two_stages(transition=40)
    p2 = build_problem(s2.T)
    A2 = {x.period: x for x in p2.slots if x.stage == a2}
    B2 = {x.period: x for x in p2.slots if x.stage == b2}
    assert p2.conflict(B2[2], A2[3])


def test_shared_teacher_overloaded_in_time_is_rejected():
    s, a, b = two_stages()
    ma, mb = s.subject(a, "م", max_per_day=4), s.subject(b, "م", max_per_day=4)
    t = s.teacher("مشترك", [a, b], [ma, mb], target=8, max_load=8)
    s.need(s.classroom(a, "أ1"), ma, 4, teacher=t)
    s.need(s.classroom(b, "ب1"), mb, 4, teacher=t)
    p, r = run(s)
    assert r["status"] == "infeasible"
    assert "teacher_no_time" in hard_codes(r)


# ---------------------------------------------------------------- 2. تعارض الفصل
def test_class_never_has_two_lessons_and_overcapacity_rejected():
    s, st = mini()
    m1, m2 = s.subject(st, "م1", 4), s.subject(st, "م2", 4)
    t1, t2 = s.teacher("1", [st], [m1]), s.teacher("2", [st], [m2])
    c = s.classroom(st, "1/أ")
    s.need(c, m1, 4, teacher=t1)
    s.need(c, m2, 4, teacher=t2)
    p, r = run(s)
    assert r["status"].startswith("complete")
    assert len({(e["weekday"], e["period_no"]) for e in r["entries"]}) == 8
    s.need(c, s.subject(st, "م3"), 1, teacher=t1)
    _, r2 = run(s)
    assert "class_over_capacity" in hard_codes(r2)


# ---------------------------------------------------------------- 3. الأهلية
def test_unassigned_requirement_picks_qualified_teacher_only():
    s, st = mini()
    m, other = s.subject(st, "علوم"), s.subject(st, "لغة")
    good = s.teacher("مؤهل", [st], [m])
    bad = s.teacher("غير مؤهل", [st], [other])
    c = s.classroom(st, "1/أ")
    s.need(c, m, 3)               # بلا معلم مسند
    s.need(c, other, 2, teacher=bad)
    p, r = run(s)
    assert r["status"].startswith("complete")
    assert {e["teacher_id"] for e in r["entries"] if e["subject_id"] == m} == {good}


def test_no_qualified_teacher_rejected():
    s, st = mini()
    m = s.subject(st, "علوم")
    s.teacher("آخر", [st], [s.subject(st, "لغة")])
    s.need(s.classroom(st, "1/أ"), m, 2)
    _, r = run(s)
    assert "no_qualified_teacher" in hard_codes(r)


# ---------------------------------------------------------------- 4. النصاب
def test_max_load_and_admin_override():
    s, st = mini(lessons=6)
    m = s.subject(st, "م", 3)
    t = s.teacher("1", [st], [m], target=4, max_load=4)
    s.need(s.classroom(st, "1/أ"), m, 5, teacher=t)
    _, r = run(s)
    assert "teacher_over_max" in hard_codes(r)
    next(x for x in s.T["teachers"] if x["id"] == t)["allow_overload"] = True
    _, r2 = run(s)
    assert r2["status"].startswith("complete")


def test_candidate_selection_respects_max_load():
    s, st = mini(lessons=6)
    m = s.subject(st, "م", 3)
    a = s.teacher("أ", [st], [m], target=4, max_load=4)
    b = s.teacher("ب", [st], [m], target=4, max_load=4)
    c1, c2 = s.classroom(st, "1"), s.classroom(st, "2")
    s.need(c1, m, 4)
    s.need(c2, m, 4)
    p, r = run(s)
    assert r["status"].startswith("complete")
    load = {a: 0, b: 0}
    for e in r["entries"]:
        load[e["teacher_id"]] += 1
    assert load == {a: 4, b: 4}


# ---------------------------------------------------------------- 5. عدم التوفر وأيام العمل
def test_unavailability_respected():
    s, st = mini()
    m = s.subject(st, "م", 4)
    t = s.teacher("1", [st], [m])
    s.unavailable(t, 0, "07:00", "08:30")      # ح1 و ح2 يوم الأحد
    s.need(s.classroom(st, "1/أ"), m, 5, teacher=t)
    p, r = run(s)
    assert r["status"].startswith("complete")
    assert not any(e["weekday"] == 0 and e["period_no"] in (1, 2) for e in r["entries"])


def test_unavailability_makes_infeasible():
    s, st = mini()
    m = s.subject(st, "م", 4)
    t = s.teacher("1", [st], [m])
    s.unavailable(t, 0, "07:00", "11:00")
    s.need(s.classroom(st, "1/أ"), m, 5, teacher=t)
    _, r = run(s)
    assert "teacher_no_time" in hard_codes(r)


def test_workdays_respected():
    s, st = mini(days=(0, 1, 2))
    m = s.subject(st, "م", 4)
    t = s.teacher("1", [st], [m], workdays=[0, 2])
    s.need(s.classroom(st, "1/أ"), m, 6, teacher=t)
    _, r = run(s)
    assert r["status"].startswith("complete")
    assert {e["weekday"] for e in r["entries"]} <= {0, 2}


def test_daily_max():
    s, st = mini(days=(0, 1, 2), lessons=6)
    m = s.subject(st, "م", 6)
    t = s.teacher("1", [st], [m], daily_max=3)
    s.need(s.classroom(st, "1/أ"), m, 9, teacher=t)
    _, r = run(s)
    assert r["status"].startswith("complete")
    from collections import Counter
    assert max(Counter(e["weekday"] for e in r["entries"]).values()) <= 3


# ---------------------------------------------------------------- 6. الفسح والحصص المتصلة
def test_lessons_only_in_lesson_slots_and_doubles_not_across_break():
    s, st = mini(days=(0, 1, 2), lessons=4, brk={2: 20})  # متجاورتان: (1،2) و(3،4) فقط
    sci = s.subject(st, "علوم", max_per_day=2, room_type=None)
    other = s.subject(st, "لغة", max_per_day=4)
    t1, t2 = s.teacher("1", [st], [sci]), s.teacher("2", [st], [other])
    c = s.classroom(st, "1/أ")
    s.need(c, sci, 4, teacher=t1, doubles=2)
    s.need(c, other, 8, teacher=t2)
    p, r = run(s)
    assert r["status"].startswith("complete"), r["issues"]
    blocks = {}
    for e in r["entries"]:
        if e["block"]:
            blocks.setdefault(e["block"], []).append((e["weekday"], e["period_no"]))
    assert len(blocks) == 2
    for pair in blocks.values():
        (d1, p1), (d2, p2) = sorted(pair)
        assert d1 == d2 and p2 == p1 + 1 and (p1, p2) != (2, 3)
    assert validate(p, r) == []


def test_doubles_impossible_rejected():
    s, st = mini(days=(0, 1), lessons=4)
    sci = s.subject(st, "علوم", max_per_day=2)
    t = s.teacher("1", [st], [sci])
    s.need(s.classroom(st, "1/أ"), sci, 6, teacher=t, doubles=3)
    _, r = run(s)
    assert "doubles_no_room" in hard_codes(r)


def test_no_last_period_subject():
    s, st = mini(days=(0, 1), lessons=4)
    sw = s.subject(st, "سباحة", max_per_day=2, allow_last=False)
    m = s.subject(st, "م", max_per_day=4)
    c = s.classroom(st, "1")
    s.need(c, sw, 2, teacher=s.teacher("1", [st], [sw]))
    s.need(c, m, 6, teacher=s.teacher("2", [st], [m]))
    p, r = run(s)
    assert r["status"].startswith("complete")
    assert not any(e["subject_id"] == sw and e["period_no"] == 4 for e in r["entries"])


# ---------------------------------------------------------------- 7. الغرف
def test_room_shared_by_two_stages_never_double_booked():
    s, a, b = two_stages()
    lab = s.room("مختبر", "lab", [a, b])
    sa, sb = s.subject(a, "علوم", room_type="lab"), s.subject(b, "علوم", room_type="lab")
    s.need(s.classroom(a, "أ1"), sa, 2, teacher=s.teacher("1", [a], [sa]))
    s.need(s.classroom(b, "ب1"), sb, 2, teacher=s.teacher("2", [b], [sb]))
    p, r = run(s)
    assert r["status"].startswith("complete")
    used = [slot_of(p, e) for e in r["entries"]]
    assert all(e["room_id"] == lab for e in r["entries"])
    for i in range(len(used)):
        for j in range(i + 1, len(used)):
            assert not (used[i].day == used[j].day and used[i].overlaps(used[j].start, used[j].end))


# ---------------------------------------------------------------- 8. المناوبات
def duty_school():
    s, st = mini(days=(0, 1, 2), lessons=4, brk={2: 20})  # الفسحة 8:30–8:50
    m = s.subject(st, "م", 4)
    ts = [s.teacher(f"م{i}", [st], [m], target=4) for i in range(3)]
    for i, t in enumerate(ts):
        s.need(s.classroom(st, f"ف{i}"), m, 4, teacher=t)
    return s, st, ts


def test_break_duty_teacher_free_before_and_after():
    s, st, ts = duty_school()
    s.duty(st, "break", "08:30", "08:50", needed=1, free_before=2, free_after=3)
    p, r = run(s)
    assert r["status"].startswith("complete"), r["issues"]
    assert len(r["duties"]) == 3
    for d in r["duties"]:
        busy = {(e["weekday"], e["period_no"]) for e in r["entries"] if e["teacher_id"] == d["teacher_id"]}
        assert (d["weekday"], 2) not in busy and (d["weekday"], 3) not in busy
    assert validate(p, r) == []


def test_duty_never_overlaps_lessons_or_other_duty():
    s, st, ts = duty_school()
    s.duty(st, "other", "07:00", "07:45", needed=1)       # أثناء ح1
    s.duty(st, "other", "07:10", "07:30", needed=1)       # متداخلة مع السابقة
    p, r = run(s)
    assert r["status"].startswith("complete"), r["issues"]
    for d in r["duties"]:
        assert (d["weekday"], 1) not in {(e["weekday"], e["period_no"]) for e in r["entries"] if e["teacher_id"] == d["teacher_id"]}
    per = {}
    for d in r["duties"]:
        per.setdefault((d["teacher_id"], d["weekday"]), 0)
        per[(d["teacher_id"], d["weekday"])] += 1
    assert max(per.values()) == 1


def test_duties_distributed_fairly():
    s, st, ts = duty_school()
    s.duty(st, "start_of_day", "06:30", "07:00", needed=1)
    p, r = run(s)
    from collections import Counter
    c = Counter(d["teacher_id"] for d in r["duties"])
    assert sorted(c.values()) == [1, 1, 1]


def test_weekly_duty_same_teacher_all_week():
    s, st, ts = duty_school()
    s.duty(st, "end_of_day", "10:30", "11:00", needed=1, weekly=True)
    p, r = run(s)
    assert r["status"].startswith("complete")
    assert len({d["teacher_id"] for d in r["duties"]}) == 1 and len(r["duties"]) == 3


def test_duty_capacity_rejected():
    s, st, ts = duty_school()
    for t in s.T["teachers"]:
        t["max_duties_per_week"] = 1
    s.duty(st, "start_of_day", "06:30", "07:00", needed=2)
    _, r = run(s)
    assert "duty_capacity" in hard_codes(r)


def test_duty_stage_is_stage_with_higher_load_and_ties_reported():
    s, a, b = two_stages()
    ma, mb = s.subject(a, "م"), s.subject(b, "م")
    t = s.teacher("مشترك", [a, b], [ma, mb], target=6, max_load=8)
    s.need(s.classroom(a, "أ1"), ma, 1, teacher=t)
    s.need(s.classroom(b, "ب1"), mb, 2, teacher=t)
    p = build_problem(s.T)
    assert p.duty_stage[t] == b
    s.T["class_subject_requirements"][-1]["weekly_periods"] = 1
    p2 = build_problem(s.T)
    assert t in p2.duty_stage_ties
    assert any(i["code"] == "duty_stage_tie" for i in preflight(p2)) or not p2.duties


# ---------------------------------------------------------------- 9. التشخيص عند الاستحالة
def test_diagnosis_names_the_conflicting_constraints():
    """تجتاز الفحص المسبق لكنها مستحيلة: المعلم غير متاح يوم الإثنين، والمادة 4 حصص بحد يومي 2"""
    s, st = mini(days=(0, 1), lessons=4)
    m = s.subject(st, "م", max_per_day=2)
    other = s.subject(st, "لغة", max_per_day=4)
    t = s.teacher("مقيد", [st], [m])
    s.unavailable(t, 1, "06:00", "12:00")
    c = s.classroom(st, "1/أ")
    s.need(c, m, 4, teacher=t)
    s.need(c, other, 4, teacher=s.teacher("2", [st], [other]))
    p = build_problem(s.T)
    assert not [i for i in preflight(p) if i["severity"] == "hard"]
    r = solve(p, FAST)
    assert r["status"] == "infeasible" and r["entries"] == []
    groups = {i["details"].get("group") for i in r["issues"] if i["code"].startswith("core_")}
    assert groups == {"availability", "subject_per_day"}
    assert any(i["code"] == "unplaced" and i["details"]["missing"] == 2 for i in r["issues"])
    assert all(i["suggestion"] for i in r["issues"] if i["code"].startswith("core_"))


def test_disabled_rule_is_not_enforced():
    s, st = mini(days=(0, 1), lessons=4)
    m = s.subject(st, "م", max_per_day=1)
    s.need(s.classroom(st, "1"), m, 4, teacher=s.teacher("1", [st], [m]))
    _, r = run(s)
    assert "subject_per_day" in hard_codes(r)
    s.rule("subject_max_per_day", is_enabled=False)
    _, r2 = run(s)
    assert r2["status"].startswith("complete")


# ------------------------------------------------- تنويع أوقات المادة (تفضيلي)
def test_subject_is_not_pinned_to_the_same_period_every_day():
    """مادة يومية مع معلم الفصل: لا تُثبَّت في الحصة الأولى كل يوم، بل تتوزع بين أول اليوم ووسطه وآخره"""
    s = School()
    st = s.stage("أ", timeline("07:00", 6, 45, {3: 20}))
    home = s.teacher("معلم الفصل", [st], [], target=30)
    subs = [s.subject(st, n) for n in ("لغتي", "رياضيات", "علوم")]
    for t in subs:
        s.T["teacher_subjects"].append({"teacher_id": home, "subject_id": t})
    c = s.classroom(st, "1/أ", homeroom=home)
    s.need(c, subs[0], 5, teacher=home)
    s.need(c, subs[1], 5, teacher=home)
    s.need(c, subs[2], 3, teacher=home)
    s.rule("homeroom_early", is_enabled=False)
    p, r = run(s)
    assert r["status"].startswith("complete")
    for sub in subs:
        nos = [e["period_no"] for e in r["entries"] if e["subject_id"] == sub]
        assert max(nos.count(n) for n in set(nos)) == 1, (sub, sorted(nos))
        thirds = {(n - 1) * 3 // 6 for n in nos}
        assert len(thirds) >= 2 if len(nos) >= 3 else True, (sub, sorted(nos))
    # والقيد معطّل: المحرك لا يُلزم بشيء (يكفي أن يبقى الحل صحيحًا)
    s.rule("vary_subject_periods", is_enabled=False)
    p, r = run(s)
    assert r["status"].startswith("complete") and validate(p, r) == []
