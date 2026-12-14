"""مدارس عشوائية يُفحص ناتجها بالمدقق المستقل (صفر مخالفات)، والمدقق نفسه يكتشف كل نوع مخالفة."""
from __future__ import annotations

import copy
import os

import pytest
from factory import random_school

from ajyal_engine.demo import build
from ajyal_engine.model import build_problem
from ajyal_engine.solver import Options, solve
from ajyal_engine.validate import validate

SEEDS = range(int(os.environ.get("RANDOM_SCHOOLS", "6")))


@pytest.mark.parametrize("seed", SEEDS)
def test_random_school_has_zero_violations(seed):
    p = build_problem(random_school(seed).T)
    r = solve(p, Options(time_limit=6, workers=4))
    assert r["status"] in ("complete", "complete_with_warnings"), [i["message"] for i in r["issues"] if i["severity"] == "hard"]
    assert validate(p, r) == []
    assert len(r["entries"]) == sum(q.weekly for q in p.requirements)
    assert len(r["duties"]) == sum(d.needed for d in p.duties)
    f = r["fairness"]
    assert 0 <= f["overall"] <= 100 and all(0 <= t["score"] <= 100 for t in f["teachers"])


@pytest.fixture(scope="module")
def solved():
    p = build_problem(random_school(1).T)
    r = solve(p, Options(time_limit=5, workers=4))
    assert validate(p, r) == []
    return p, r


def codes(p, sol):
    return {v["code"] for v in validate(p, sol)}


def test_validator_detects_class_and_teacher_overlap(solved):
    p, r = solved
    sol = copy.deepcopy(r)
    a = sol["entries"][0]
    b = next(e for e in sol["entries"] if e["classroom_id"] == a["classroom_id"] and e["subject_id"] != a["subject_id"])
    b["weekday"], b["period_no"] = a["weekday"], a["period_no"]
    assert "class_overlap" in codes(p, sol)
    sol = copy.deepcopy(r)
    a = sol["entries"][0]
    b = next(e for e in sol["entries"] if e["teacher_id"] == a["teacher_id"] and e["classroom_id"] != a["classroom_id"]
             and (e["weekday"], e["period_no"]) != (a["weekday"], a["period_no"]))
    b["weekday"], b["period_no"] = a["weekday"], a["period_no"]
    assert "teacher_overlap" in codes(p, sol)


def test_validator_detects_counts_teacher_and_duties(solved):
    p, r = solved
    sol = copy.deepcopy(r)
    sol["entries"].pop()
    assert "weekly_count" in codes(p, sol)
    sol = copy.deepcopy(r)
    other = next(t for t in p.teachers if t != sol["entries"][0]["teacher_id"])
    sol["entries"][0]["teacher_id"] = other
    assert "wrong_teacher" in codes(p, sol)
    sol = copy.deepcopy(r)
    sol["duties"].pop()
    assert "duty_count" in codes(p, sol)
    sol = copy.deepcopy(r)
    d = next(x for x in sol["duties"] if any(dd.free_before and dd.requirement == x["duty_requirement_id"] for dd in p.duties))
    e = next(e for e in sol["entries"] if e["teacher_id"] != d["teacher_id"] and p.classrooms[e["classroom_id"]].stage
             == next(dd.stage for dd in p.duties if dd.requirement == d["duty_requirement_id"]))
    # اجعل المناوب يُدرّس الحصة التي قبل الفسحة
    e["teacher_id"], e["weekday"], e["period_no"] = d["teacher_id"], d["weekday"], 2
    assert {"duty_not_free"} & codes(p, sol)


def test_validator_detects_broken_double_and_room(solved):
    p, r = solved
    sol = copy.deepcopy(r)
    e = next(e for e in sol["entries"] if e["block"])
    e["block"] = None
    assert {"double_broken", "double_count"} & codes(p, sol)
    sol = copy.deepcopy(r)
    e = next(e for e in sol["entries"] if e["room_id"])
    e["room_id"] = None
    assert "room_missing" in codes(p, sol)


@pytest.mark.slow
def test_full_demo_school():
    """المدرسة التجريبية كاملة: 33 فصلًا و58 معلمًا و1155 حصة و130 مناوبة"""
    p = build_problem(build())
    r = solve(p, Options(time_limit=float(os.environ.get("DEMO_TIME", "40")), workers=8))
    assert r["status"] in ("complete", "complete_with_warnings")
    assert len(r["entries"]) == 1155 and len(r["duties"]) == 130
    assert validate(p, r) == []
    shared = [t for t, tt in p.teachers.items() if len(tt.stages) > 1]
    assert shared and all(any(e["teacher_id"] == t for e in r["entries"]) for t in shared)
