"""مولّد مدارس صغيرة للاختبارات: يعيد صفوفًا بأسماء أعمدة قاعدة البيانات نفسها."""
from __future__ import annotations

import random
import uuid
from itertools import count

_n = count()


def uid() -> str:
    return str(uuid.UUID(int=next(_n) + 1))


HARD = ["class_no_overlap", "teacher_no_overlap", "teacher_qualified", "teacher_max_load", "teacher_availability",
        "teacher_daily_max", "double_periods", "subject_max_per_day", "room_no_overlap", "duty_no_overlap",
        "duty_requires_free_adjacent"]
SOFT = {"avoid_three_consecutive": 30, "minimize_gaps": 8, "balance_week": 10, "fair_last_periods": 15, "fair_duties": 20,
        "avoid_heavy_day": 10, "spread_subject": 3, "teacher_preferences": 1, "minimize_stage_switch": 6,
        "avoid_lesson_duty_lesson": 4, "homeroom_early": 2, "vary_subject_periods": 6}


class School:
    def __init__(self, days=(0, 1, 2, 3, 4)):
        self.days = list(days)
        self.T: dict[str, list] = {k: [] for k in (
            "stages", "stage_days", "timing_profiles", "periods", "rooms", "subjects", "classrooms", "teachers",
            "teacher_stage_assignments", "teacher_subjects", "class_subject_requirements", "teacher_availability",
            "teacher_preferences", "scheduling_rules", "duty_periods", "duty_locations", "duty_requirements")}
        for c in HARD:
            self.T["scheduling_rules"].append({"code": c, "is_hard": True, "is_enabled": True, "weight": 0, "params": {}})
        for c, w in SOFT.items():
            self.T["scheduling_rules"].append({"code": c, "is_hard": False, "is_enabled": True, "weight": w,
                                               "params": {"max_consecutive": 2} if c == "avoid_three_consecutive" else {}})

    def rule(self, code, **kw):
        r = next(r for r in self.T["scheduling_rules"] if r["code"] == code)
        r.update(kw)

    def stage(self, name, timeline, transition=0, sort=0):
        """timeline: [('lesson','07:00','07:45'), ('break','07:45','08:05'), ...]"""
        sid = uid()
        self.T["stages"].append({"id": sid, "name": name, "code": name, "transition_minutes": transition, "sort_order": sort})
        for d in self.days:
            self.T["stage_days"].append({"stage_id": sid, "weekday": d})
        pid = uid()
        self.T["timing_profiles"].append({"id": pid, "stage_id": sid, "is_default": True})
        n = 0
        for seq, (kind, a, b) in enumerate(timeline):
            if kind == "lesson":
                n += 1
            self.T["periods"].append({"timing_profile_id": pid, "weekday": None, "seq": seq, "kind": kind,
                                      "period_no": n if kind == "lesson" else None, "start_time": a, "end_time": b})
        return sid

    def subject(self, stage, name, max_per_day=2, allow_last=True, room_type=None):
        i = uid()
        self.T["subjects"].append({"id": i, "stage_id": stage, "code": name, "name": name, "max_per_day": max_per_day,
                                   "allow_last_period": allow_last, "required_room_type": room_type})
        return i

    def room(self, name, room_type, stages=()):
        i = uid()
        self.T["rooms"].append({"id": i, "name": name, "room_type": room_type, "stage_ids": list(stages)})
        return i

    def teacher(self, name, stages, subjects, target=20, max_load=None, daily_max=7, daily_min=0, workdays=None,
                can_duty=True, max_duties=5, duty_stage=None, overload=False):
        i = uid()
        self.T["teachers"].append({"id": i, "full_name": name, "employee_code": name, "weekly_load_target": target,
                                   "weekly_load_max": max_load if max_load is not None else target + 4, "daily_max": daily_max,
                                   "daily_min": daily_min, "workdays": workdays if workdays is not None else self.days,
                                   "can_do_duty": can_duty, "max_duties_per_week": max_duties,
                                   "duty_stage_override_id": duty_stage, "allow_overload": overload})
        for s in stages:
            self.T["teacher_stage_assignments"].append({"teacher_id": i, "stage_id": s})
        for s in subjects:
            self.T["teacher_subjects"].append({"teacher_id": i, "subject_id": s})
        return i

    def classroom(self, stage, name, grade=1, homeroom=None):
        i = uid()
        self.T["classrooms"].append({"id": i, "stage_id": stage, "name": name, "grade": grade, "sort_order": len(self.T["classrooms"]),
                                     "homeroom_teacher_id": homeroom})
        return i

    def need(self, classroom, subject, weekly, teacher=None, doubles=0):
        i = uid()
        self.T["class_subject_requirements"].append({"id": i, "classroom_id": classroom, "subject_id": subject,
                                                     "weekly_periods": weekly, "double_periods": doubles, "teacher_id": teacher})
        return i

    def unavailable(self, teacher, day, a, b, hard=True):
        self.T["teacher_availability"].append({"teacher_id": teacher, "weekday": day, "start_time": a, "end_time": b, "is_hard": hard})

    def duty(self, stage, kind, a, b, needed=1, free_before=None, free_after=None, weekly=False, days=None, excluded=()):
        per = uid()
        self.T["duty_periods"].append({"id": per, "stage_id": stage, "kind": kind, "name": f"{kind}-{per[-4:]}",
                                       "start_time": a, "end_time": b, "report_minutes_before": 0})
        loc = uid()
        self.T["duty_locations"].append({"id": loc, "name": f"موقع {loc[-4:]}"})
        r = uid()
        self.T["duty_requirements"].append({"id": r, "duty_location_id": loc, "duty_period_id": per, "weekdays": days or self.days,
                                            "frequency": "weekly" if weekly else "daily", "teachers_needed": needed,
                                            "require_free_period_before": free_before, "require_free_period_after": free_after,
                                            "eligible_teacher_ids": [], "excluded_teacher_ids": list(excluded)})
        return r


def timeline(start="07:00", lessons=6, length=45, breaks: dict[int, int] | None = None) -> list:
    """جدول زمني: breaks = {بعد_الحصة_رقم: مدة_الفسحة}"""
    breaks = breaks or {}
    h, m = map(int, start.split(":"))
    t = h * 60 + m
    out = []
    f = lambda x: f"{x // 60:02d}:{x % 60:02d}"  # noqa: E731
    for n in range(1, lessons + 1):
        out.append(("lesson", f(t), f(t + length)))
        t += length
        if n in breaks:
            out.append(("break", f(t), f(t + breaks[n])))
            t += breaks[n]
    return out


def random_school(seed: int) -> School:
    """مدرسة عشوائية قابلة للحل غالبًا: مرحلتان بتوقيتين مختلفين ومعلم مشترك ومناوبات"""
    rnd = random.Random(seed)
    s = School()
    lessons = rnd.choice([5, 6])
    a = s.stage("أ", timeline("07:00", lessons, 45, {2: 25}), sort=0)
    b = s.stage("ب", timeline("07:00", lessons, rnd.choice([40, 45, 50]), {3: 30}), transition=rnd.choice([0, 5]), sort=1)
    s.room("مختبر 1", "lab", [a, b])
    s.room("مختبر 2", "lab", [a, b])
    plan = {5: [7, 5, 5, 4, 4], 6: [8, 6, 6, 6, 4]}[lessons]
    shared = None
    for st in (a, b):
        subs = [s.subject(st, f"م{k}", max_per_day=2, room_type="lab" if k == 2 else None) for k in range(5)]
        ncls = rnd.choice([2, 3])
        per_sub = list(plan)
        per_sub[0] -= rnd.choice([0, 1])     # خانة فارغة أحيانًا
        cls = [s.classroom(st, f"{st[-2:]}-{c}") for c in range(ncls)]
        for k, sub in enumerate(subs):
            if k == 4 and shared is not None:
                t = shared                       # المعلم المشترك بين المرحلتين
                s.T["teacher_stage_assignments"].append({"teacher_id": t, "stage_id": st})
                s.T["teacher_subjects"].append({"teacher_id": t, "subject_id": sub})
                row = next(r for r in s.T["teachers"] if r["id"] == t)
                row["weekly_load_max"] += ncls * per_sub[k]
            else:
                t = s.teacher(f"م{k}-{st[-2:]}", [st], [sub], target=ncls * per_sub[k], max_load=ncls * per_sub[k] + 2)
                if k == 4:
                    shared = t
            for c in cls:
                s.need(c, sub, per_sub[k], teacher=t, doubles=1 if k == 2 else 0)
    s.duty(a, "break", "08:30", "08:55", needed=1, free_before=2, free_after=3)
    s.duty(b, "start_of_day", "06:30", "07:00", needed=1)
    return s
