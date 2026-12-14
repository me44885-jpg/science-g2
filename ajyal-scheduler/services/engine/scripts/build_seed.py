"""يولّد supabase/seed.sql من ajyal_engine.demo (مصدر واحد للبيانات التجريبية)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ajyal_engine import demo  # noqa: E402

ORDER = [
    "schools", "academic_years", "academic_terms", "stages", "stage_days", "timing_profiles",
    "periods", "rooms", "subjects", "teachers", "teacher_stage_assignments", "teacher_subjects",
    "classrooms", "class_subject_requirements", "scheduling_rules", "duty_periods",
    "duty_locations", "duty_requirements", "duty_sheets",
]
ARRAY_TYPES = {"stage_ids": "uuid[]", "weekdays": "smallint[]", "instructions": "text[]",
               "eligible_teacher_ids": "uuid[]", "excluded_teacher_ids": "uuid[]",
               "workdays": "smallint[]"}
JSON_COLS = {"branding", "params", "value"}


def lit(col: str, v: object) -> str:
    if v is None:
        return "null"
    if col in JSON_COLS:
        return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, list):
        inner = ",".join(lit("", x) for x in v)
        return f"array[{inner}]::{ARRAY_TYPES[col]}"
    return "'" + str(v).replace("'", "''") + "'"


def main() -> None:
    data = demo.build()
    out = ["-- مولَّد تلقائيًا من services/engine/scripts/build_seed.py — لا تعدّله يدويًا",
           "-- بيانات تجريبية (أسماء وهمية) قابلة للحذف عبر: select app.delete_demo_data();", ""]
    for table in ORDER:
        rows = data.get(table, [])
        if not rows:
            continue
        cols = sorted({c for r in rows for c in r})
        out.append(f"insert into public.{table} ({', '.join(cols)}) values")
        vals = [f"  ({', '.join(lit(c, r.get(c)) for c in cols)})" for r in rows]
        out.append(",\n".join(vals) + ";\n")
    target = Path(__file__).resolve().parents[3] / "supabase" / "seed.sql"
    target.write_text("\n".join(out), encoding="utf-8")
    print(f"wrote {target} ({sum(len(data.get(t, [])) for t in ORDER)} rows)")


if __name__ == "__main__":
    main()
