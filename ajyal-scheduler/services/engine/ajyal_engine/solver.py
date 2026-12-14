"""نموذج CP-SAT لجدول الحصص والمناوبات معًا.

القيود الإلزامية تُبنى عبر Builder.hard(group, ...)؛ في الوضع العادي تُضاف مباشرة، وفي وضع التشخيص
تُربط كل مجموعة قابلة للإرخاء بمتغير افتراض (assumption) لاستخراج أصغر مجموعة قيود متعارضة.
القيود البنيوية (عدد حصص المادة، عدم التعارض) لا تُرخى أبدًا.
"""
from __future__ import annotations

import math
import time
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Callable

from ortools.sat.python import cp_model

from .model import WEEKDAY_NAMES, Problem, Slot, time_cliques
from .preflight import eligible_for_duty, issue, preflight

Progress = Callable[[int, str], None]


@dataclass
class Options:
    time_limit: float = 60.0
    workers: int = 8
    seed: int = 0
    diagnose_time: float = 30.0
    relaxed_time: float = 30.0
    skip_preflight: bool = False


# --------------------------------------------------------------------------- builder
@dataclass
class Builder:
    p: Problem
    diagnose: bool = False
    slack: bool = False            # وضع الإرخاء: يسمح بعدم وضع بعض الحصص مع عقوبة كبيرة
    m: cp_model.CpModel = field(default_factory=cp_model.CpModel)
    groups: dict[tuple, cp_model.IntVar] = field(default_factory=dict)
    x: dict[tuple[int, int], cp_model.IntVar] = field(default_factory=dict)      # (req, slot)
    z: dict[tuple[int, int], cp_model.IntVar] = field(default_factory=dict)      # بداية حصة متصلة
    rv: dict[tuple[int, int, str], cp_model.IntVar] = field(default_factory=dict)  # غرفة
    busy: dict[tuple[str, int], cp_model.IntVar] = field(default_factory=dict)
    y: dict[tuple[str, str], cp_model.IntVar] = field(default_factory=dict)      # (duty key|weekly req, teacher)
    lack: dict[int, cp_model.IntVar] = field(default_factory=dict)
    terms: list = field(default_factory=list)                                    # (weight, expr, label)

    # -- مجموعات الإرخاء
    def lit(self, group: tuple) -> list:
        if not self.diagnose:
            return []
        v = self.groups.get(group)
        if v is None:
            v = self.groups[group] = self.m.NewBoolVar(str(group))
        return [v]

    def add(self, ct, group: tuple | None = None):
        c = self.m.Add(ct)
        if group is not None:
            ls = self.lit(group)
            if ls:
                c.OnlyEnforceIf(ls)
        return c

    def penal(self, code: str, expr, mult: float = 1.0, label: str = "") -> None:
        r = self.p.rules.get(code)
        if r is not None and (not r.enabled or r.hard):
            return
        w = (r.weight if r else 1) * mult
        if w > 0:
            self.terms.append((w, expr, code))

    # -- البناء
    def build(self) -> "Builder":
        p, m = self.p, self.m
        reqs = p.requirements
        self.teacher_of = {i: q.teacher for i, q in enumerate(reqs)}

        # ---------- متغيرات الحصص
        self.req_slots: dict[int, list[Slot]] = {}
        for i, q in enumerate(reqs):
            st = p.stages[q.stage]
            sub = p.subjects[q.subject]
            ss = st.slots
            self.req_slots[i] = ss
            for s in ss:
                v = m.NewBoolVar(f"x{i}_{s.idx}")
                self.x[(i, s.idx)] = v
                if not sub.allow_last and st.last_slot.get(s.day) == s.idx:
                    self.add(v == 0, ("last_period", q.subject))

        # المعلم غير المثبت: اختيار معلم واحد للاحتياج طوال الأسبوع
        self.assign: dict[tuple[int, str], cp_model.IntVar] = {}
        self.prod: dict[tuple[int, str, int], cp_model.IntVar] = {}
        for i, q in enumerate(reqs):
            if q.teacher or not q.candidates:
                continue
            vs = []
            for t in q.candidates:
                a = m.NewBoolVar(f"a{i}_{t[:6]}")
                self.assign[(i, t)] = a
                vs.append(a)
                for s in self.req_slots[i]:
                    pv = m.NewBoolVar("")
                    xv = self.x[(i, s.idx)]
                    m.AddImplication(pv, a)
                    m.AddImplication(pv, xv)
                    m.AddBoolOr([pv, a.Not(), xv.Not()])
                    self.prod[(i, t, s.idx)] = pv
            m.AddExactlyOne(vs)

        # ---------- الفصل: حصة واحدة في الخانة، وعدد الحصص المطلوب
        by_class: dict[str, list[int]] = defaultdict(list)
        for i, q in enumerate(reqs):
            by_class[q.classroom].append(i)
        for cid, idxs in by_class.items():
            stage = p.stages[p.classrooms[cid].stage]
            for s in stage.slots:
                m.AddAtMostOne([self.x[(i, s.idx)] for i in idxs])
        for i, q in enumerate(reqs):
            tot = sum(self.x[(i, s.idx)] for s in self.req_slots[i])
            if self.slack:
                lk = m.NewIntVar(0, q.weekly, f"lack{i}")
                self.lack[i] = lk
                m.Add(tot + lk == q.weekly)
            else:
                m.Add(tot == q.weekly)

        # ---------- الحد اليومي للمادة والحصص المتصلة
        for i, q in enumerate(reqs):
            st = p.stages[q.stage]
            sub = p.subjects[q.subject]
            zday: dict[int, list] = defaultdict(list)
            if q.doubles and p.on("double_periods"):
                for a, b in st.adjacent.items():
                    zv = m.NewBoolVar(f"z{i}_{a}")
                    self.z[(i, a)] = zv
                    m.AddImplication(zv, self.x[(i, a)])
                    m.AddImplication(zv, self.x[(i, b)])
                    zday[p.slots[a].day].append(zv)
                for d, zs in zday.items():
                    m.AddAtMostOne(zs)                     # متصلة واحدة في اليوم
                need = sum(self.z[(i, a)] for a in st.adjacent)
                if self.slack:
                    self.add(need <= q.doubles, ("doubles", q.id))
                else:
                    self.add(need == q.doubles, ("doubles", q.id))
            for d in st.days:
                day = [self.x[(i, s.idx)] for s in st.by_day.get(d, [])]
                cap = sub.max_per_day if p.on("subject_max_per_day") else len(day)
                if zday.get(d):
                    # يومان في اليوم نفسه فقط إن كانتا الحصة المتصلة
                    self.add(sum(day) <= 1 + sum(zday[d]), ("doubles", q.id))
                    self.add(sum(day) <= max(cap, 2), ("subject_per_day", q.id))
                else:
                    self.add(sum(day) <= cap, ("subject_per_day", q.id))

        # ---------- الغرف
        self._rooms()

        # ---------- المعلم: الانشغال في كل خانة
        terms: dict[tuple[str, int], list] = defaultdict(list)
        for i, q in enumerate(reqs):
            if q.teacher:
                for s in self.req_slots[i]:
                    terms[(q.teacher, s.idx)].append(self.x[(i, s.idx)])
        for (i, t, si), pv in self.prod.items():
            terms[(t, si)].append(pv)
        for (t, si), ts in terms.items():
            b = m.NewBoolVar(f"b{t[:6]}_{si}")
            m.Add(sum(ts) == b)
            self.busy[(t, si)] = b
        self._teacher_constraints()

        # ---------- المناوبات
        self._duties()

        # ---------- القيود التفضيلية
        self._soft()
        obj = []
        for w, e, _ in self.terms:
            obj.append(int(round(w)) * e)
        if self.slack:
            obj.append(100000 * sum(self.lack.values()))
        if obj:
            m.Minimize(sum(obj))
        return self

    def B(self, t: str, si: int):
        return self.busy.get((t, si), 0)

    # -------------------------------------------------------------- rooms
    def _rooms(self) -> None:
        p, m = self.p, self.m
        by_room: dict[str, list[tuple[int, Slot]]] = defaultdict(list)
        for i, q in enumerate(p.requirements):
            if not q.needs_room or not q.rooms:
                continue
            for s in self.req_slots[i]:
                vs = []
                for r in q.rooms:
                    v = m.NewBoolVar(f"r{i}_{s.idx}_{r[:4]}")
                    self.rv[(i, s.idx, r)] = v
                    vs.append(v)
                    by_room[r].append((i, s))
                m.Add(sum(vs) == self.x[(i, s.idx)])
            st = p.stages[q.stage]
            for a, b in st.adjacent.items():
                zv = self.z.get((i, a))
                if zv is not None:
                    for r in q.rooms:
                        m.Add(self.rv[(i, a, r)] == self.rv[(i, b, r)]).OnlyEnforceIf(zv)
        if not p.on("room_no_overlap"):
            return
        same_time = lambda a, b: a.idx == b.idx or (a.day == b.day and a.overlaps(b.start, b.end))  # noqa: E731
        for r, items in by_room.items():
            slots = {s.idx: s for _, s in items}
            by_slot: dict[int, list] = defaultdict(list)
            for i, s in items:
                by_slot[s.idx].append(self.rv[(i, s.idx, r)])
            for cl in time_cliques(p, list(slots.values()), same_time):
                vs = [v for si in cl for v in by_slot[si]]
                if len(vs) > 1:
                    self.add(sum(vs) <= 1, ("room", r))

    # -------------------------------------------------------------- teachers
    def _teacher_constraints(self) -> None:
        p, m = self.p, self.m
        clique_cache: dict[tuple, list[list[int]]] = {}
        load_terms: dict[str, list] = defaultdict(list)
        for i, q in enumerate(p.requirements):
            if q.teacher:
                load_terms[q.teacher].append(q.weekly)
        for (i, t), a in self.assign.items():
            load_terms[t].append(p.requirements[i].weekly * a)

        self.dayload: dict[tuple[str, int], cp_model.IntVar] = {}
        for t, tt in p.teachers.items():
            slots = p.teacher_slots(t)
            key = tuple(tt.stages)
            if len(tt.stages) > 1:
                if key not in clique_cache:
                    clique_cache[key] = time_cliques(p, slots)
                for cl in clique_cache[key]:
                    bs = [self.busy[(t, si)] for si in cl if (t, si) in self.busy]
                    if len(bs) > 1:
                        m.Add(sum(bs) <= 1)
            # الأيام وعدم التوفر
            for s in slots:
                b = self.busy.get((t, s.idx))
                if b is None:
                    continue
                if s.day not in tt.workdays:
                    self.add(b == 0, ("workdays", t))
                for d, a, e, hard, _ in tt.unavailable:
                    if d == s.day and s.overlaps(a, e):
                        if hard and p.on("teacher_availability"):
                            self.add(b == 0, ("availability", t))
                        else:
                            self.penal("teacher_preferences", b, 10, "soft_unavailable")
            # النصاب
            if load_terms[t] and p.on("teacher_max_load") and not tt.allow_overload:
                if any(not isinstance(v, int) for v in load_terms[t]):
                    self.add(sum(load_terms[t]) <= tt.max_load, ("max_load", t))
            # الحد اليومي
            days = sorted({s.day for s in slots})
            for d in days:
                bs = [self.busy[(t, s.idx)] for s in slots if s.day == d and (t, s.idx) in self.busy]
                if not bs:
                    continue
                dl = m.NewIntVar(0, len(bs), f"dl{t[:6]}_{d}")
                m.Add(dl == sum(bs))
                self.dayload[(t, d)] = dl
                if p.on("teacher_daily_max"):
                    self.add(dl <= tt.daily_max, ("daily_max", t))
                    if tt.daily_min and d in tt.workdays:
                        self.add(dl >= tt.daily_min, ("daily_min", t))

    # -------------------------------------------------------------- duties
    def _duties(self) -> None:
        p, m = self.p, self.m
        self.duty_vars: dict[str, dict[str, cp_model.IntVar]] = {}    # duty slot key -> teacher -> var
        self.duty_count: dict[str, list] = defaultdict(list)
        weekly_vars: dict[tuple[str, str], cp_model.IntVar] = {}
        for d in p.duties:
            el = eligible_for_duty(p, d)
            # الأسبوعية: المعلم نفسه طوال الأسبوع، فيلزم صلاحيته لكل الأيام
            if d.weekly:
                others = [o for o in p.duties if o.requirement == d.requirement]
                ok = set(el)
                for o in others:
                    ok &= set(eligible_for_duty(p, o))
                el = [t for t in el if t in ok]
            vs = {}
            for t in el:
                if d.weekly:
                    k = (d.requirement, t)
                    if k not in weekly_vars:
                        weekly_vars[k] = m.NewBoolVar(f"yw{d.requirement[:6]}_{t[:6]}")
                        self.duty_count[t].append(weekly_vars[k])
                    v = weekly_vars[k]
                else:
                    v = m.NewBoolVar(f"y{d.key[:8]}_{t[:6]}")
                    self.duty_count[t].append(v)
                vs[t] = v
                self.y[(d.key, t)] = v
            self.duty_vars[d.key] = vs
            if len(vs) < d.needed:
                # يكتشفه الفحص المسبق؛ هنا نضيف قيدًا مستحيلًا مربوطًا بمجموعة واضحة
                self.add(sum(vs.values()) == d.needed, ("duty_count", d.requirement))
                continue
            self.add(sum(vs.values()) == d.needed, ("duty_count", d.requirement))

        # لكل معلم: لا تداخل مع حصصه ولا مع مناوبة أخرى، والتفرغ قبل/بعد، والحد الأسبوعي
        by_teacher: dict[str, list] = defaultdict(list)
        for d in p.duties:
            for t, v in self.duty_vars[d.key].items():
                by_teacher[t].append((d, v))
        for t, items in by_teacher.items():
            tt = p.teachers[t]
            slots = p.teacher_slots(t)
            for d, v in items:
                st = p.stages[d.stage]
                for s in slots:
                    if s.day != d.day or (t, s.idx) not in self.busy:
                        continue
                    gap = 0 if s.stage == d.stage else max(st.transition, p.stages[s.stage].transition)
                    if s.overlaps(d.start, d.end, gap) and p.on("duty_no_overlap"):
                        m.Add(v + self.busy[(t, s.idx)] <= 1)
                if p.on("duty_requires_free_adjacent"):
                    for pn in (d.free_before, d.free_after):
                        if not pn:
                            continue
                        ref = next((s for s in st.by_day.get(d.day, []) if s.period == pn), None)
                        if ref is None:
                            continue
                        for s in slots:
                            if (t, s.idx) in self.busy and (s.idx == ref.idx or p.conflict(s, ref)):
                                self.add(v + self.busy[(t, s.idx)] <= 1, ("duty_free", d.requirement))
            # مناوبتان متداخلتان
            if p.on("duty_no_overlap"):
                for a in range(len(items)):
                    for b in range(a + 1, len(items)):
                        d1, v1 = items[a]
                        d2, v2 = items[b]
                        if v1 is v2:
                            continue
                        if d1.day == d2.day and d1.start < d2.end and d2.start < d1.end:
                            m.Add(v1 + v2 <= 1)
            cnt = self.duty_count[t]
            if cnt:
                self.add(sum(cnt) <= tt.max_duties, ("max_duties", t))

    # -------------------------------------------------------------- soft
    def _soft(self) -> None:
        p, m = self.p, self.m
        T = p.teachers
        # تجميع خانات المعلم حسب (مرحلة، يوم) بالترتيب
        for t, tt in T.items():
            per_stage_day: dict[tuple[str, int], list[Slot]] = defaultdict(list)
            for s in p.teacher_slots(t):
                if (t, s.idx) in self.busy:
                    per_stage_day[(s.stage, s.day)].append(s)
            mc = int(p.rule("avoid_three_consecutive").params.get("max_consecutive", 2) or 2)
            compact = any(x["kind"] == "prefer_compact" for x in tt.prefs)
            for (_, d), ss in per_stage_day.items():
                st = p.stages[ss[0].stage]
                day = [s for s in st.by_day[d]]
                bs = [self.B(t, s.idx) for s in day]
                # حصص متتالية أكثر من الحد
                for k in range(len(day) - mc):
                    win = bs[k:k + mc + 1]
                    if all(isinstance(b, int) for b in win):
                        continue
                    v = m.NewBoolVar("")
                    m.Add(sum(win) - mc <= v)
                    self.penal("avoid_three_consecutive", v)
                # الفجوات: نمط مشغول-فارغ-مشغول
                for k in range(1, len(day) - 1):
                    a, b, c = bs[k - 1], bs[k], bs[k + 1]
                    if isinstance(a, int) or isinstance(c, int):
                        continue
                    g = m.NewBoolVar("")
                    m.Add(a - b + c - 1 <= g)
                    self.penal("minimize_gaps", g, 2 if compact else 1)
            # التوازن خلال الأسبوع والأيام الثقيلة
            dls = [(d, self.dayload[(t, d)]) for d in sorted(tt.workdays) if (t, d) in self.dayload]
            if len(dls) > 1:
                hi = m.NewIntVar(0, 15, "")
                lo = m.NewIntVar(0, 15, "")
                for _, dl in dls:
                    m.Add(hi >= dl)
                    m.Add(lo <= dl)
                spread = m.NewIntVar(0, 15, "")
                m.Add(spread == hi - lo)
                self.penal("balance_week", spread)
                thr = int(p.rule("avoid_heavy_day").params.get("heavy_threshold", 6) or 6)
                for _, dl in dls:
                    h = m.NewIntVar(0, 15, "")
                    m.Add(h >= dl - thr)
                    self.penal("avoid_heavy_day", h)
            # التنقل بين المراحل
            if len(tt.stages) > 1:
                for d in sorted(tt.workdays):
                    ins = []
                    for sid in tt.stages:
                        bs = [self.busy[(t, s.idx)] for s in p.stages[sid].by_day.get(d, []) if (t, s.idx) in self.busy]
                        if bs:
                            u = m.NewBoolVar("")
                            m.AddMaxEquality(u, bs)
                            ins.append(u)
                    if len(ins) > 1:
                        sw = m.NewIntVar(0, len(ins), "")
                        m.Add(sw >= sum(ins) - 1)
                        self.penal("minimize_stage_switch", sw)
            # تفضيلات المعلم
            for pref in tt.prefs:
                w = (pref.get("weight") or 10) / 10
                val = pref.get("value") or {}
                kind = pref["kind"]
                slots = [s for s in p.teacher_slots(t) if (t, s.idx) in self.busy]
                pick: list[Slot] = []
                if kind == "avoid_day":
                    pick = [s for s in slots if s.day == val.get("weekday")]
                elif kind == "avoid_first_period":
                    pick = [s for s in slots if s.period == 1]
                elif kind == "avoid_last_period":
                    pick = [s for s in slots if p.stages[s.stage].last_slot.get(s.day) == s.idx]
                elif kind == "avoid_period":
                    pick = [s for s in slots if s.period == val.get("period_no")]
                elif kind == "prefer_day_off":
                    offs = []
                    for d in sorted(tt.workdays):
                        bs = [self.busy[(t, s.idx)] for s in slots if s.day == d]
                        if not bs:
                            continue
                        o = m.NewBoolVar("")
                        for b in bs:
                            m.AddImplication(o, b.Not())
                        offs.append(o)
                    if offs:
                        miss = m.NewBoolVar("")
                        m.Add(sum(offs) + miss >= 1)
                        self.penal("teacher_preferences", miss, w * 10)
                for s in pick:
                    self.penal("teacher_preferences", self.busy[(t, s.idx)], w)

        # عدالة الحصص الأخيرة: كل معلم قريب من حصته المتناسبة مع نصابه
        last_terms: dict[str, list] = defaultdict(list)
        for (t, si), b in self.busy.items():
            s = p.slots[si]
            if p.stages[s.stage].last_slot.get(s.day) == si:
                last_terms[t].append(b)
        loads: dict[str, int] = defaultdict(int)
        for q in p.requirements:
            if q.teacher:
                loads[q.teacher] += q.weekly
        total_load = sum(loads.values()) or 1
        total_last = 0
        for cid, c in p.classrooms.items():
            st = p.stages[c.stage]
            need = sum(q.weekly for q in p.requirements if q.classroom == cid)
            total_last += len(st.last_slot) * need / max(len(st.slots), 1)
        for t, ls in last_terms.items():
            share = math.ceil(total_last * loads.get(t, 0) / total_load)
            e = m.NewIntVar(0, len(ls), "")
            m.Add(e >= sum(ls) - share)
            self.penal("fair_last_periods", e)

        # عدالة المناوبات داخل كل مرحلة
        if p.duties:
            pool: dict[str, list[str]] = defaultdict(list)
            need: dict[str, int] = defaultdict(int)
            seen_weekly = set()
            for d in p.duties:
                if d.weekly:
                    if d.requirement in seen_weekly:
                        continue
                    seen_weekly.add(d.requirement)
                need[d.stage] += d.needed
            for t, cnt in self.duty_count.items():
                pool[p.duty_stage.get(t) or ""].append(t)
            for st, ts in pool.items():
                if not ts:
                    continue
                avg = need.get(st, 0) / len(ts)
                hi_share, lo_share = math.ceil(avg), math.floor(avg)
                for t in ts:
                    c = sum(self.duty_count[t])
                    over = m.NewIntVar(0, 20, "")
                    under = m.NewIntVar(0, 20, "")
                    m.Add(over >= c - hi_share)
                    m.Add(under >= lo_share - c)
                    self.penal("fair_duties", over, 2)
                    self.penal("fair_duties", under)
            # حصة ثم مناوبة ثم حصة
            for (key, t), v in self.y.items():
                d = next(x for x in p.duties if x.key == key)
                ss = [s for s in p.stages[d.stage].by_day.get(d.day, []) if (t, s.idx) in self.busy]
                before = [s for s in ss if s.end <= d.start]
                after = [s for s in ss if s.start >= d.end]
                if before and after:
                    b1 = self.busy[(t, max(before, key=lambda s: s.end).idx)]
                    b2 = self.busy[(t, min(after, key=lambda s: s.start).idx)]
                    g = m.NewBoolVar("")
                    m.Add(v + b1 + b2 - 2 <= g)
                    self.penal("avoid_lesson_duty_lesson", g)

        # توزيع المادة: تجنب يومين متتاليين للمواد القليلة
        for i, q in enumerate(p.requirements):
            st = p.stages[q.stage]
            if q.weekly > math.ceil(len(st.days) / 2) or q.weekly < 2:
                continue
            has = {}
            for d in st.days:
                xs = [self.x[(i, s.idx)] for s in st.by_day.get(d, [])]
                h = m.NewBoolVar("")
                m.AddMaxEquality(h, xs)
                has[d] = h
            for d1, d2 in zip(st.days, st.days[1:]):
                v = m.NewBoolVar("")
                m.Add(has[d1] + has[d2] - 1 <= v)
                self.penal("spread_subject", v)

        # تنويع أوقات المادة: لا تُثبَّت المادة في الحصة نفسها كل يوم، وتتوزع بين بداية اليوم ووسطه وآخره
        if self.p.on("vary_subject_periods"):
            for i, q in enumerate(p.requirements):
                st = p.stages[q.stage]
                if q.weekly < 2:
                    continue
                by_no: dict[int, list] = defaultdict(list)
                for d in st.days:
                    for s in st.by_day.get(d, []):
                        if (i, s.idx) in self.x:
                            by_no[s.period].append(self.x[(i, s.idx)])
                if not by_no:
                    continue
                nos = sorted(by_no)
                # الحصة نفسها في أكثر من يوم (المادة اليومية تُسمح لها بتكرار محدود)
                cap = max(1, math.ceil(q.weekly / len(nos)))
                for no in nos:
                    if len(by_no[no]) <= cap:
                        continue
                    v = m.NewIntVar(0, len(by_no[no]), "")
                    m.Add(v >= sum(by_no[no]) - cap)
                    self.penal("vary_subject_periods", v)
                # ثلث اليوم: بداية/وسط/آخر
                if q.weekly >= 3 and len(nos) >= 3:
                    third = len(nos) / 3
                    parts = [[n for k, n in enumerate(nos) if int(k // third) == j] for j in range(3)]
                    cap3 = math.ceil(q.weekly / 3) + (1 if q.weekly >= 6 else 0)
                    for part in parts:
                        xs = [x for n in part for x in by_no[n]]
                        if len(xs) <= cap3:
                            continue
                        v = m.NewIntVar(0, len(xs), "")
                        m.Add(v >= sum(xs) - cap3)
                        self.penal("vary_subject_periods", v, 2)

        # معلم الفصل في الحصة الأولى
        for cid, c in p.classrooms.items():
            if not c.homeroom:
                continue
            idxs = [i for i, q in enumerate(p.requirements) if q.classroom == cid and q.teacher == c.homeroom]
            if not idxs:
                continue
            st = p.stages[c.stage]
            for d in st.days:
                first = st.by_day.get(d, [None])[0]
                if first is None:
                    continue
                miss = m.NewBoolVar("")
                m.Add(sum(self.x[(i, first.idx)] for i in idxs) + miss >= 1)
                self.penal("homeroom_early", miss)


# --------------------------------------------------------------------------- solve
class _Progress(cp_model.CpSolverSolutionCallback):
    def __init__(self, cb: Progress | None, limit: float):
        super().__init__()
        self.cb, self.limit, self.t0, self.n = cb, limit, time.time(), 0

    def on_solution_callback(self) -> None:
        self.n += 1
        if self.cb:
            el = time.time() - self.t0
            self.cb(min(95, 20 + int(75 * el / max(self.limit, 1))), f"حل رقم {self.n} — قيمة العقوبات {int(self.ObjectiveValue())}")


def _solver(opts: Options, limit: float) -> cp_model.CpSolver:
    s = cp_model.CpSolver()
    s.parameters.max_time_in_seconds = limit
    s.parameters.num_search_workers = opts.workers
    s.parameters.random_seed = opts.seed
    # بلا استرخاء خطي: أسرع في تحسين هذا النوع من النماذج (مُقاس على المدرسة التجريبية)
    s.parameters.linearization_level = 0
    return s


def extract(b: Builder, s: cp_model.CpSolver) -> dict:
    p = b.p
    entries = []
    for i, q in enumerate(p.requirements):
        teacher = q.teacher or next((t for (j, t), a in b.assign.items() if j == i and s.Value(a)), None)
        st = p.stages[q.stage]
        starts = {a for a in st.adjacent if (i, a) in b.z and s.Value(b.z[(i, a)])}
        block_of = {}
        for a in starts:
            block_of[a] = block_of[st.adjacent[a]] = f"{q.id}:{a}"
        for sl in b.req_slots[i]:
            if s.Value(b.x[(i, sl.idx)]):
                room = next((r for r in q.rooms if (i, sl.idx, r) in b.rv and s.Value(b.rv[(i, sl.idx, r)])), None)
                entries.append({"requirement_id": q.id, "classroom_id": q.classroom, "subject_id": q.subject, "teacher_id": teacher,
                                "room_id": room, "stage_id": q.stage, "weekday": sl.day, "period_no": sl.period,
                                "slot": sl.idx, "block": block_of.get(sl.idx)})
    duties = []
    for d in p.duties:
        for t, v in b.duty_vars.get(d.key, {}).items():
            if s.Value(v):
                duties.append({"duty_requirement_id": d.requirement, "teacher_id": t, "weekday": d.day, "key": d.key})
    return {"entries": entries, "duties": duties}


GROUP_TEXT = {
    "availability": ("أوقات عدم توفر {t}", "خفّف أوقات عدم توفر {t} أو اجعل بعضها تفضيليًا"),
    "workdays": ("أيام عمل {t}", "أضف يوم عمل لـ {t}"),
    "daily_max": ("الحد اليومي لحصص {t}", "ارفع الحد اليومي لـ {t}"),
    "daily_min": ("الحد الأدنى اليومي لـ {t}", "خفّض الحد الأدنى اليومي لـ {t}"),
    "max_load": ("الحد الأعلى لنصاب {t}", "ارفع نصاب {t} الأعلى أو وزّع حصصه"),
    "max_duties": ("الحد الأعلى لمناوبات {t}", "ارفع حد مناوبات {t}"),
    "subject_per_day": ("الحد اليومي لمادة {s} في {c}", "ارفع الحد اليومي لمادة {s}"),
    "doubles": ("الحصص المتصلة لمادة {s} في {c}", "قلّل عدد الحصص المتصلة المطلوبة لمادة {s}"),
    "last_period": ("منع {s} من الحصة الأخيرة", "اسمح لمادة {s} بالحصة الأخيرة"),
    "room": ("سعة الغرفة {r}", "أضف غرفة مماثلة لـ {r} أو قلّل الحصص التي تحتاجها"),
    "duty_count": ("عدد مناوبي {d}", "قلّل عدد المناوبين المطلوب في {d} أو وسّع المؤهلين"),
    "duty_free": ("شرط تفرغ مناوب {d} قبل الفسحة وبعدها", "ألغِ شرط التفرغ لمناوبة {d} أو زد عدد المؤهلين"),
}


def _describe(p: Problem, g: tuple) -> dict:
    kind, ref = g
    T, S, C = p.teachers, p.subjects, p.classrooms
    fmt: dict[str, str] = {"t": "", "s": "", "c": "", "r": "", "d": ""}
    details: dict = {"group": kind}
    if kind in ("availability", "workdays", "daily_max", "daily_min", "max_load", "max_duties"):
        fmt["t"] = T[ref].name
        details["teacher_ids"] = [ref]
    elif kind in ("subject_per_day", "doubles"):
        q = next(q for q in p.requirements if q.id == ref)
        fmt["s"], fmt["c"] = S[q.subject].name, C[q.classroom].name
        details.update(subject_ids=[q.subject], classroom_ids=[q.classroom])
    elif kind == "last_period":
        fmt["s"] = S[ref].name
        details["subject_ids"] = [ref]
    elif kind == "room":
        fmt["r"] = p.rooms[ref]["name"]
        details["room_ids"] = [ref]
    elif kind in ("duty_count", "duty_free"):
        d = next(d for d in p.duties if d.requirement == ref)
        fmt["d"] = f"{d.location_name} ({d.period_name})"
        details["duty_requirement_ids"] = [ref]
    label, sug = GROUP_TEXT[kind]
    return {"label": label.format(**fmt), "suggestion": sug.format(**fmt), "details": details}


def diagnose(p: Problem, opts: Options, cb: Progress | None = None) -> list[dict]:
    """يعيد أصغر مجموعة من القيود القابلة للإرخاء التي تجعل المسألة مستحيلة"""
    b = Builder(p, diagnose=True).build()
    m = b.m
    m.ClearObjective()
    lits = list(b.groups.values())
    m.AddAssumptions(lits)
    s = _solver(opts, opts.diagnose_time)
    st = s.Solve(m)
    if st != cp_model.INFEASIBLE:
        return [{"inconclusive": True}] if st == cp_model.UNKNOWN else []
    core_idx = s.SufficientAssumptionsForInfeasibility()
    by_index = {v.Index(): g for g, v in b.groups.items()}
    core = [by_index[i] for i in core_idx if i in by_index]
    if not core:
        # التعارض بنيوي (عدد الحصص/عدم التعارض) لا يمكن إرخاؤه
        return [{"structural": True}]
    # تصغير الجوهر بالحذف
    if cb:
        cb(90, "تحديد القيود المتعارضة بدقة…")
    deadline = time.time() + opts.diagnose_time
    i = 0
    while i < len(core) and len(core) > 1 and time.time() < deadline:
        trial = core[:i] + core[i + 1:]
        m.ClearAssumptions()
        m.AddAssumptions([b.groups[g] for g in trial])
        s2 = _solver(opts, max(2.0, min(10.0, deadline - time.time())))
        if s2.Solve(m) == cp_model.INFEASIBLE:
            core = trial
        else:
            i += 1
    return [{"group": g, **_describe(p, g)} for g in core]


def relaxed(p: Problem, opts: Options) -> list[dict]:
    """حل مُرخى يسمح بعدم وضع حصص؛ يعيد الحصص التي تعذّر وضعها"""
    b = Builder(p, slack=True).build()
    s = _solver(opts, opts.relaxed_time)
    st = s.Solve(b.m)
    if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return []
    out = []
    for i, lk in b.lack.items():
        n = s.Value(lk)
        if n:
            q = p.requirements[i]
            out.append({"requirement_id": q.id, "classroom_id": q.classroom, "subject_id": q.subject, "teacher_id": q.teacher, "missing": n})
    return out


def solve(p: Problem, opts: Options | None = None, cb: Progress | None = None) -> dict:
    from .fairness import fairness
    from .validate import validate

    opts = opts or Options()
    t0 = time.time()
    cb = cb or (lambda *_: None)
    cb(2, "الفحص المسبق للبيانات…")
    pre = preflight(p)
    issues = list(pre)
    if not opts.skip_preflight and any(i["severity"] == "hard" for i in pre):
        return {"status": "infeasible", "stage": "preflight", "issues": issues, "entries": [], "duties": [],
                "stats": {"seconds": round(time.time() - t0, 2)}}

    cb(8, "بناء نموذج القيود…")
    b = Builder(p).build()
    proto = b.m.Proto()
    cb(15, f"المحرك يبحث عن حل ({len(proto.variables)} متغيرًا، {len(proto.constraints)} قيدًا)…")
    s = _solver(opts, opts.time_limit)
    st = s.Solve(b.m, _Progress(cb, opts.time_limit))
    stats = {"seconds": round(time.time() - t0, 2), "status": s.StatusName(st), "variables": len(proto.variables),
             "constraints": len(proto.constraints), "objective": s.ObjectiveValue() if st in (cp_model.OPTIMAL, cp_model.FEASIBLE) else None,
             "bound": s.BestObjectiveBound() if st in (cp_model.OPTIMAL, cp_model.FEASIBLE) else None, "optimal": st == cp_model.OPTIMAL}

    if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        sol = extract(b, s)
        violations = validate(p, sol)
        if violations:
            # لا يُحفظ جدول يخالف قيدًا إلزاميًا مهما كان السبب
            issues += [issue("hard", "validation", v["message"], "", **v.get("details", {})) for v in violations]
            return {"status": "infeasible", "stage": "validation", "issues": issues, "entries": [], "duties": [], "stats": stats}
        fair = fairness(p, sol)
        soft = soft_report(p, sol, fair)
        issues += soft
        status = "complete_with_warnings" if any(i["severity"] == "soft" for i in issues) else "complete"
        return {"status": status, "issues": issues, **sol, "fairness": fair, "stats": stats}

    if st == cp_model.INFEASIBLE:
        cb(85, "لا يوجد حل — تشخيص الأسباب…")
        core = diagnose(p, opts, cb)
        if core and core[0].get("inconclusive"):
            issues.append(issue("hard", "diagnosis_inconclusive", "لم يتمكن المحرك من تحديد القيد المسبب بدقة خلال المهلة",
                                "راجع الحصص التي تعذّر وضعها أدناه، فهي تشير غالبًا إلى موضع المشكلة"))
        elif core and core[0].get("structural"):
            issues.append(issue("hard", "structural", "تعارض بنيوي: عدد الحصص المطلوبة لا يمكن توزيعه دون تعارض المعلمين أو الفصول",
                                "راجع أنصبة المعلمين المشتركين بين المراحل وتوزيع الحصص على الفصول"))
        elif core:
            names = "؛ ".join(c["label"] for c in core)
            issues.append(issue("hard", "infeasible_core", f"هذه القيود معًا تمنع إنشاء الجدول: {names}",
                                "يكفي إرخاء أحدها لإزالة هذا التعارض"))
            for c in core:
                issues.append(issue("hard", f"core_{c['group'][0]}", c["label"], c["suggestion"], **c["details"]))
        cb(95, "حصر الحصص التي يتعذر وضعها…")
        for u in relaxed(p, opts):
            issues.append(issue("hard", "unplaced", f"تعذّر وضع {u['missing']} من حصص {p.subjects[u['subject_id']].name} في {p.classrooms[u['classroom_id']].name}",
                                "", classroom_ids=[u["classroom_id"]], subject_ids=[u["subject_id"]],
                                teacher_ids=[u["teacher_id"]] if u["teacher_id"] else [], missing=u["missing"]))
        return {"status": "infeasible", "stage": "solver", "issues": issues, "entries": [], "duties": [], "stats": stats}

    issues.append(issue("hard", "no_solution_in_time", f"لم يُعثر على حل خلال {int(opts.time_limit)} ثانية",
                        "زد مهلة البحث، أو خفّف بعض القيود (الحد اليومي، أوقات عدم التوفر، شرط التفرغ للمناوبة)"))
    return {"status": "infeasible", "stage": "timeout", "issues": issues, "entries": [], "duties": [], "stats": stats}


def same_period_repeats(sol: dict) -> int:
    """عدد مرات تكرار المادة للفصل في رقم الحصة نفسه في أيام مختلفة (بعد أول مرة).
    المادة اليومية (5 حصص فأكثر) يُسمح لها بتكرار واحد لكل رقم حصة."""
    from collections import Counter
    by = Counter((e["classroom_id"], e["subject_id"], e["period_no"]) for e in sol.get("entries", []))
    weekly = Counter((e["classroom_id"], e["subject_id"]) for e in sol.get("entries", []))
    return sum(max(0, n - (2 if weekly[(c, s)] >= 8 else 1)) for (c, s, _), n in by.items())


def soft_report(p: Problem, sol: dict, fair: dict) -> list[dict]:
    """تحذيرات القيود التفضيلية التي لم تتحقق بالكامل (ملخصة)"""
    out = []
    agg = fair["totals"]
    texts = [
        ("consecutive", "avoid_three_consecutive", "مرات تجاوز الحصص المتتالية للحد"),
        ("gaps", "minimize_gaps", "فجوات منفردة في جداول المعلمين"),
        ("heavy_days", "avoid_heavy_day", "أيام مرتفعة الضغط"),
        ("switches", "minimize_stage_switch", "أيام تنقل فيها معلم بين المرحلتين"),
    ]
    for key, code, label in texts:
        n = agg.get(key, 0)
        if n and p.on(code):
            ts = [t["teacher_id"] for t in fair["teachers"] if t.get(key)]
            out.append(issue("soft", code, f"{label}: {n}", "", teacher_ids=ts[:20], count=n))
    if p.on("vary_subject_periods"):
        rep = same_period_repeats(sol)
        if rep:
            out.append(issue("soft", "vary_subject_periods",
                             f"مواد تكررت في رقم الحصة نفسه لأكثر من يوم: {rep}", "يمكن تحريكها يدويًا من شاشة التعديل"))
    for t in fair["teachers"]:
        if t["score"] < 60:
            out.append(issue("soft", "low_fairness", f"درجة عدالة منخفضة لـ {t['name']}: {t['score']}", "راجع توزيع حصصه ومناوباته يدويًا",
                             teacher_ids=[t["teacher_id"]]))
    return out


__all__ = ["Options", "Builder", "solve", "diagnose", "relaxed", "extract", "WEEKDAY_NAMES"]
