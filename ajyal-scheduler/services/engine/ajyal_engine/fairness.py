"""مقاييس العدالة الأسبوعية ودرجة لكل معلم ودرجة عامة للجدول.

درجة المعلم = 100 − مجموع (الوزن × زيادة المعلم النسبية عن متوسط زملائه في كل عبء)، محصورة بين 0 و100:
الحصص الأخيرة والمتتالية والفجوات (لكل 10 حصص)، والمناوبات (مقارنة بزملاء مرحلة المناوبة)،
إضافة إلى عدم توازن الأيام وأيام الضغط والتنقل بين المراحل.
الدرجة العامة = متوسط الدرجات − نصف الانحراف المعياري بينها (حتى لا يُخفي المتوسط ظلمًا لمعلم واحد).
"""
from __future__ import annotations

import statistics
from collections import Counter, defaultdict

from .model import Problem, Slot

WEIGHTS = {"last": 20, "consecutive": 15, "gaps": 15, "duties": 20, "balance": 10, "heavy": 10, "switches": 10}


def teacher_metrics(p: Problem, sol: dict) -> dict[str, dict]:
    slot_at = {(s.stage, s.day, s.period): s for s in p.slots}
    mine: dict[str, list[Slot]] = defaultdict(list)
    for e in sol.get("entries", []):
        t = e.get("teacher_id")
        s = slot_at.get((p.classrooms[e["classroom_id"]].stage, e["weekday"], e["period_no"]))
        if t and s:
            mine[t].append(s)
    duties = Counter()
    weekly_seen = set()
    weekly_reqs = {d.requirement for d in p.duties if d.weekly}
    for a in sol.get("duties", []):
        if a["duty_requirement_id"] in weekly_reqs:
            k = (a["duty_requirement_id"], a["teacher_id"])
            if k in weekly_seen:
                continue
            weekly_seen.add(k)
        duties[a["teacher_id"]] += 1

    mc = int(p.rule("avoid_three_consecutive").params.get("max_consecutive", 2) or 2)
    thr = int(p.rule("avoid_heavy_day").params.get("heavy_threshold", 6) or 6)
    out = {}
    for t, tt in p.teachers.items():
        ss = mine.get(t, [])
        busy = {s.idx for s in ss}
        per_day = Counter(s.day for s in ss)
        last = sum(1 for s in ss if p.stages[s.stage].last_slot.get(s.day) == s.idx)
        cons = gaps = switches = 0
        for d in sorted(tt.workdays | set(per_day)):
            stages_today = set()
            for sid in tt.stages:
                day = p.stages[sid].by_day.get(d, [])
                flags = [s.idx in busy for s in day]
                if any(flags):
                    stages_today.add(sid)
                run = 0
                for f in flags:
                    run = run + 1 if f else 0
                    if run > mc:
                        cons += 1
                for k in range(1, len(flags) - 1):
                    if flags[k - 1] and not flags[k] and flags[k + 1]:
                        gaps += 1
            switches += max(0, len(stages_today) - 1)
        loads = [per_day.get(d, 0) for d in sorted(tt.workdays)]
        out[t] = {
            "teacher_id": t, "name": tt.name, "lessons": len(ss), "target": tt.target, "last": last,
            "consecutive": cons, "gaps": gaps, "duties": duties.get(t, 0),
            "balance": (max(loads) - min(loads)) if loads else 0,
            "heavy_days": sum(1 for n in per_day.values() if n > thr),
            "switches": switches, "per_day": [per_day.get(d, 0) for d in range(5)],
            "shared": len(tt.stages) > 1,
        }
    return out


def fairness(p: Problem, sol: dict) -> dict:
    M = teacher_metrics(p, sol)
    active = [m for m in M.values() if m["lessons"] or m["duties"]]
    if not active:
        return {"overall": 100.0, "mean": 100.0, "stdev": 0.0, "teachers": [], "totals": {}}

    # العدالة مقارنة بالزملاء: كل عبء يُحسب بمعدله لكل 10 حصص ويُقارن بمتوسط المعلمين،
    # فلا يُعاقب المعلم على عبء يتحمله الجميع بالتساوي، بل على ما يزيد فيه عن غيره.
    def rate(m, key):
        return m[key] / max(m["lessons"], 1) * 10
    teaching = [m for m in active if m["lessons"]]
    mean_rate = {k: (statistics.mean(rate(m, k) for m in teaching) if teaching else 0.0) for k in ("last", "consecutive", "gaps")}
    duty_pool: dict[str, list[int]] = defaultdict(list)
    for m in active:
        if p.teachers[m["teacher_id"]].can_duty:
            duty_pool[p.duty_stage.get(m["teacher_id"]) or ""].append(m["duties"])
    duty_avg = {k: statistics.mean(v) for k, v in duty_pool.items() if v}

    def excess(value: float, avg: float) -> float:
        """الزيادة النسبية عن المتوسط، من 0 (لا زيادة) إلى 1 (ضعف المتوسط أو أكثر)"""
        return min(1.0, max(0.0, value - avg) / max(avg, 1.0))

    for m in active:
        tt = p.teachers[m["teacher_id"]]
        pen = 0.0
        for k in ("last", "consecutive", "gaps"):
            pen += WEIGHTS[k] * excess(rate(m, k), mean_rate[k])
        if tt.can_duty:
            pen += WEIGHTS["duties"] * excess(m["duties"], duty_avg.get(p.duty_stage.get(m["teacher_id"]) or "", 0))
        pen += WEIGHTS["balance"] * min(1.0, max(0, m["balance"] - 1) / 3)
        pen += WEIGHTS["heavy"] * min(1.0, m["heavy_days"] / 2)
        pen += WEIGHTS["switches"] * min(1.0, m["switches"] / 5)
        m["score"] = round(max(0.0, 100 - pen), 1)

    scores = [m["score"] for m in active]
    mean = statistics.mean(scores)
    sd = statistics.pstdev(scores) if len(scores) > 1 else 0.0
    totals = {k: sum(m[k] for m in active) for k in ("last", "consecutive", "gaps", "duties", "heavy_days", "switches")}
    return {
        "overall": round(max(0.0, mean - 0.5 * sd), 1), "mean": round(mean, 1), "stdev": round(sd, 1),
        "teachers": sorted(active, key=lambda m: m["score"]), "totals": totals, "weights": WEIGHTS,
    }
