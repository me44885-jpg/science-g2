"""قياس أداء المحرك على المدرسة التجريبية (بحجم المدرسة الفعلي: 33 فصلًا، 1155 حصة، 130 مناوبة).

يطبع زمن أول حل صحيح وقيمة العقوبات وتحسّنها مع الوقت، ثم مؤشرات الجودة النهائية.
الاستخدام:  python scripts/benchmark.py [المهلة بالثواني=120] [عدد الأنوية=نوى الجهاز]
داخل Docker:  docker compose exec engine python /app/scripts/benchmark.py 120
"""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ajyal_engine.demo import build  # noqa: E402
from ajyal_engine.model import build_problem  # noqa: E402
from ajyal_engine.solver import Options, same_period_repeats, solve  # noqa: E402

limit = float(sys.argv[1]) if len(sys.argv) > 1 else 120
workers = int(sys.argv[2]) if len(sys.argv) > 2 else (os.cpu_count() or 4)
t0 = time.time()
marks: list[tuple[float, str]] = []


def cb(pct: int, msg: str) -> None:
    if msg.startswith("حل رقم"):
        marks.append((time.time() - t0, msg))


p = build_problem(build())
print(f"المدرسة: {len(p.classrooms)} فصلًا، {sum(r.weekly for r in p.requirements)} حصة، المهلة {limit:.0f}ث، الأنوية {workers}")
sol = solve(p, Options(time_limit=limit, workers=workers), cb)
first = marks[0][0] if marks else None
print(f"الحالة: {sol['status']} — أول حل صحيح بعد {first:.1f}ث" if first is not None else f"الحالة: {sol['status']}")
for t, m in marks[:: max(1, len(marks) // 8)] + marks[-1:]:
    print(f"  {t:6.1f}ث  {m}")
f = sol.get("fairness", {})
print(f"العدالة العامة: {f.get('overall')}  |  تكرار المادة في الحصة نفسها: {same_period_repeats(sol)}  |  الزمن الكلي: {time.time() - t0:.1f}ث")
