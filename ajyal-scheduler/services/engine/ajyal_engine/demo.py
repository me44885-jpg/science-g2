"""بيانات تجريبية واقعية مطابقة لبنية المرحلة الابتدائية في مدارس أجيال المواهب.

- الأعداد والمواعيد والمواد والغرف ومواقع المناوبة مأخوذة من نماذج المدرسة.
- أسماء المعلمين **وهمية** (المستودع عام)، وكل الصفوف موسومة is_demo لحذفها لاحقًا.
- المعرفات ثابتة (uuid5) ليُعاد إنتاجها في الاختبارات.

المخرَج: dict[table_name, list[row_dict]] بأسماء أعمدة قاعدة البيانات نفسها.
"""
from __future__ import annotations

import uuid
from collections import defaultdict

NS = uuid.UUID("6f1c3d2a-0a4e-4b5e-9a51-a1a1a1a1a1a1")
WEEKDAYS = [0, 1, 2, 3, 4]  # الأحد..الخميس


def uid(*parts: object) -> str:
    return str(uuid.uuid5(NS, "/".join(str(p) for p in parts)))


SCHOOL_ID = uid("school")
YEAR_ID = uid("year", "1448")
TERM_ID = uid("term", "1448", 1)
LOWER = uid("stage", "primary_lower")
UPPER = uid("stage", "primary_upper")

GRADE_NAMES = {1: "أول", 2: "ثاني", 3: "ثالث", 4: "رابع", 5: "خامس", 6: "سادس"}
SECTIONS = ["أ", "ب", "ج", "د", "هـ", "و"]
SECTION_CODES = ["A", "B", "C", "D", "E", "F"]

# أسماء وهمية
FIRST = ["أحمد", "خالد", "سعد", "فيصل", "ماجد", "نايف", "سلمان", "عادل", "هشام", "وليد",
         "طلال", "بدر", "رائد", "منصور", "يزن", "كريم", "مازن", "حسام", "زيد", "أنس",
         "باسل", "جاسم", "عمار", "لؤي", "معاذ", "نبيل", "ثامر", "رامي", "سامر", "غازي"]
LAST = ["الحربي", "الزهراني", "الشمري", "العتيبي", "القرني", "المطيري", "الدوسري", "السبيعي",
        "الغامدي", "العنزي", "الشهري", "الأحمدي", "البلوي", "الجهني", "الرشيدي", "السلمي",
        "الثبيتي", "الخالدي", "العمري", "المالكي"]

# ---------------------------------------------------------------------------
# التوقيت (من ملف «التوقيت الزمني للحصص»)
# (kind, period_no, label, start, end)
# ---------------------------------------------------------------------------
TIMING = {
    LOWER: {
        "التوقيت الشتوي": [
            ("assembly", None, "الطابور الصباحي", "07:00", "07:15"),
            ("lesson", 1, "الحصة الأولى", "07:15", "08:00"),
            ("lesson", 2, "الحصة الثانية", "08:00", "08:45"),
            ("break", None, "نشاط وتربويات (الفسحة)", "08:45", "09:10"),
            ("lesson", 3, "الحصة الثالثة", "09:10", "09:55"),
            ("lesson", 4, "الحصة الرابعة", "09:55", "10:40"),
            ("lesson", 5, "الحصة الخامسة", "10:40", "11:20"),
            ("lesson", 6, "الحصة السادسة", "11:20", "12:05"),
            ("prayer", None, "الصلاة", "12:05", "12:25"),
            ("lesson", 7, "الحصة السابعة", "12:25", "13:10"),
        ],
        "التوقيت الصيفي": [
            ("lesson", 1, "الحصة الأولى", "07:00", "07:45"),
            ("lesson", 2, "الحصة الثانية", "07:45", "08:30"),
            ("break", None, "الفسحة", "08:30", "09:00"),
            ("lesson", 3, "الحصة الثالثة", "09:00", "09:45"),
            ("lesson", 4, "الحصة الرابعة", "09:45", "10:30"),
            ("lesson", 5, "الحصة الخامسة", "10:30", "11:15"),
            ("lesson", 6, "الحصة السادسة", "11:15", "12:00"),
            ("prayer", None, "الصلاة", "12:00", "12:20"),
            ("lesson", 7, "الحصة السابعة", "12:20", "13:05"),
        ],
    },
    UPPER: {
        "التوقيت الشتوي": [
            ("assembly", None, "الطابور الصباحي", "07:00", "07:15"),
            ("lesson", 1, "الحصة الأولى", "07:15", "08:00"),
            ("lesson", 2, "الحصة الثانية", "08:00", "08:45"),
            ("lesson", 3, "الحصة الثالثة", "08:45", "09:35"),
            ("break", None, "نشاط وتربويات (الفسحة)", "09:35", "10:05"),
            ("lesson", 4, "الحصة الرابعة", "10:05", "10:55"),
            ("lesson", 5, "الحصة الخامسة", "10:55", "11:45"),
            ("prayer", None, "الصلاة", "11:45", "12:10"),
            ("lesson", 6, "الحصة السادسة", "12:10", "13:00"),
            ("lesson", 7, "الحصة السابعة", "13:00", "13:45"),
        ],
        "التوقيت الصيفي": [
            ("lesson", 1, "الحصة الأولى", "07:00", "07:50"),
            ("lesson", 2, "الحصة الثانية", "07:50", "08:40"),
            ("lesson", 3, "الحصة الثالثة", "08:40", "09:30"),
            ("break", None, "الفسحة", "09:30", "10:00"),
            ("lesson", 4, "الحصة الرابعة", "10:00", "10:50"),
            ("lesson", 5, "الحصة الخامسة", "10:50", "11:40"),
            ("prayer", None, "فسحة الصلاة", "11:40", "12:05"),
            ("lesson", 6, "الحصة السادسة", "12:05", "12:55"),
            ("lesson", 7, "الحصة السابعة", "12:55", "13:40"),
        ],
    },
}

# ---------------------------------------------------------------------------
# المواد: code -> (الاسم، اللون، حصص أولية، حصص عليا 4، حصص عليا 5-6، متصلة، نوع الغرفة، وسم)
# ---------------------------------------------------------------------------
SUBJECTS = [
    # code      name                 color      L   U4  U56 dbl room                 tag
    ("ARB",   "اللغة العربية",      "#1D4ED8", 8,  5,  5,  0, None,               None),
    ("MTH",   "رياضيات",            "#10B981", 6,  5,  5,  0, None,               "وزاري/متقدمة/مستقبلية"),
    ("MTE",   "Math",               "#DC2626", 0,  2,  2,  0, None,               None),
    ("SCI",   "علوم",               "#F87171", 3,  3,  3,  0, None,               None),
    ("SCE",   "Science",            "#B91C1C", 0,  2,  2,  0, None,               None),
    ("ISL",   "دراسات إسلامية",     "#34D399", 5,  4,  4,  0, None,               None),
    ("SOC",   "اجتماعيات",          "#14B8A6", 0,  2,  2,  0, None,               None),
    ("LIF",   "مهارات حياتية",      "#15803D", 1,  1,  1,  0, None,               None),
    ("ENG",   "English",            "#DB2777", 4,  4,  4,  0, None,               None),
    ("CON",   "Conversation",       "#A855F7", 1,  1,  1,  0, None,               None),
    ("DIG",   "مهارات رقمية",       "#FACC15", 0,  1,  1,  0, None,               None),
    ("ART",   "تربية فنية",         "#92400E", 2,  1,  1,  0, None,               None),
    ("PE",    "تربية بدنية",        "#2563EB", 2,  1,  2,  0, None,               None),
    ("SWM",   "سباحة",              "#67E8F9", 1,  1,  0,  0, "pool",             None),
    ("STC",   "علوم وتكنولوجيا",    "#60A5FA", 2,  2,  2,  1, "lab_science_tech", None),
]


def _subject_periods(code: str, stage: str, grade: int) -> tuple[int, int]:
    for c, _n, _col, low, u4, u56, dbl, _room, _tag in SUBJECTS:
        if c == code:
            if stage == LOWER:
                n = low
            else:
                n = u4 if grade == 4 else u56
            return n, (dbl if n else 0)
    raise KeyError(code)


def build() -> dict[str, list[dict]]:
    T: dict[str, list[dict]] = defaultdict(list)

    T["schools"].append({
        "id": SCHOOL_ID, "name": "مدارس أجيال المواهب الأهلية", "short_name": "أجيال المواهب",
        "logo_path": "/brand/logo.png",
        "branding": {
            "ministry_line": "وزارة التعليم — الإدارة العامة للتعليم بالمنطقة الشرقية",
            "stage_line": "مدارس أجيال المواهب الأهلية - المرحلة الابتدائية",
            "footer_slogan": "رسالتنا صناعة العلماء والمتميزين",
            "principal_title": "مدير المدارس",
            "principal_name": "مدير المدارس",
            "header_logos": [],
        },
    })
    T["academic_years"].append({
        "id": YEAR_ID, "school_id": SCHOOL_ID, "name": "1448هـ (تجريبي)",
        "starts_on": "2026-08-23", "ends_on": "2027-06-10", "is_current": True, "is_demo": True,
    })
    T["academic_terms"].append({
        "id": TERM_ID, "school_id": SCHOOL_ID, "academic_year_id": YEAR_ID,
        "name": "الفصل الدراسي الأول", "sort_order": 1,
        "starts_on": "2026-08-23", "ends_on": "2027-01-14",
    })

    for sid, code, name, order, color in [
        (LOWER, "primary_lower", "الصفوف الأولية", 1, "#F59E0B"),
        (UPPER, "primary_upper", "الصفوف العليا", 2, "#0E7C86"),
    ]:
        T["stages"].append({
            "id": sid, "school_id": SCHOOL_ID, "academic_year_id": YEAR_ID, "code": code,
            "name": name, "sort_order": order, "color": color, "transition_minutes": 0,
        })
        for d in WEEKDAYS:
            T["stage_days"].append({"id": uid("sd", sid, d), "school_id": SCHOOL_ID,
                                    "stage_id": sid, "weekday": d, "is_active": True})
        for pname, rows in TIMING[sid].items():
            tp = uid("tp", sid, pname)
            T["timing_profiles"].append({
                "id": tp, "school_id": SCHOOL_ID, "stage_id": sid, "name": pname,
                "is_default": pname == "التوقيت الشتوي", "is_active": pname == "التوقيت الشتوي",
            })
            for seq, (kind, pno, label, st, en) in enumerate(rows, start=1):
                T["periods"].append({
                    "id": uid("p", tp, seq), "school_id": SCHOOL_ID, "timing_profile_id": tp,
                    "weekday": None, "seq": seq, "kind": kind, "period_no": pno,
                    "label": label, "start_time": st, "end_time": en,
                })

    # ----------------------------------------------------------------- الغرف
    rooms = {
        "LAB1": ("مختبر العلوم والتكنولوجيا 1", "lab_science_tech", [LOWER]),
        "LAB2": ("مختبر العلوم والتكنولوجيا 2", "lab_science_tech", [UPPER]),
        "LAB3": ("مختبر العلوم والتكنولوجيا 3", "lab_science_tech", [UPPER]),
        "POOL": ("المسبح", "pool", []),
    }
    for key, (name, rtype, stages) in rooms.items():
        T["rooms"].append({"id": uid("room", key), "school_id": SCHOOL_ID, "name": name,
                           "room_type": rtype, "stage_ids": stages, "is_demo": True})

    # ----------------------------------------------------------------- المواد
    subj_id: dict[tuple[str, str], str] = {}
    for sid in (LOWER, UPPER):
        for code, name, color, low, u4, u56, dbl, room, tag in SUBJECTS:
            if (sid == LOWER and low == 0) or (sid == UPPER and u4 == 0 and u56 == 0):
                continue
            i = uid("subj", sid, code)
            subj_id[(sid, code)] = i
            T["subjects"].append({
                "id": i, "school_id": SCHOOL_ID, "stage_id": sid, "code": code, "name": name,
                "specialization": name, "color": color, "display_tag": tag,
                "default_weekly_periods": low if sid == LOWER else u56 or u4,
                "double_periods_per_week": dbl, "allow_last_period": code != "STC",
                "max_per_day": 2 if code in ("ARB", "MTH") or dbl else 1,
                "required_room_type": room,
            })

    # ----------------------------------------------------------------- الفصول
    classes: list[tuple[str, str, int, int]] = []  # (id, stage, grade, section_index)
    for sid, grades in ((LOWER, {1: 4, 2: 5, 3: 6}), (UPPER, {4: 6, 5: 6, 6: 6})):
        order = 0
        for g, n in grades.items():
            for s in range(n):
                order += 1
                cid = uid("class", g, s)
                classes.append((cid, sid, g, s))
                gate_time = "6:50" if s % 2 == 0 else "7:00"
                exit_time = "1:10" if sid == LOWER else "1:45"
                T["classrooms"].append({
                    "id": cid, "school_id": SCHOOL_ID, "stage_id": sid, "grade": g,
                    "section": SECTIONS[s], "code": f"{g}{SECTION_CODES[s]}",
                    "name": f"{GRADE_NAMES[g]}/{SECTIONS[s]}", "student_count": 24,
                    "sort_order": order,
                    "print_notes": (f"* دخول الطلاب للمدرسة من البوابة رقم (3) قبل الساعة {gate_time} صباحًا.\n"
                                    f"* خروج الطلاب من البوابة رقم (3) الساعة {exit_time} ظهرًا يوميًا (من الأحد إلى الخميس)."),
                })

    # ----------------------------------------------------------------- المعلمون
    names = iter(f"{f} {l}" for l in LAST for f in FIRST)
    teachers: dict[str, dict] = {}

    def teacher(key: str, spec: str, stages: list[str], subjects: list[str],
                target: int = 24, duties: int = 4) -> str:
        t_id = uid("teacher", key)
        nm = next(names)
        teachers[key] = {"id": t_id, "stages": stages, "subjects": subjects}
        T["teachers"].append({
            "id": t_id, "school_id": SCHOOL_ID, "employee_code": f"DEMO-{len(teachers):03d}",
            "full_name": nm, "short_name": nm.split()[0] + " " + nm.split()[1].removeprefix("ال"),
            "specialization": spec, "weekly_load_target": target, "weekly_load_max": max(target, 24),
            "daily_max": 6, "daily_min": 0, "can_do_duty": True, "max_duties_per_week": duties,
            "is_demo": True,
        })
        for st in stages:
            T["teacher_stage_assignments"].append({
                "id": uid("tsa", key, st), "school_id": SCHOOL_ID, "teacher_id": t_id, "stage_id": st})
            for code in subjects:
                if (st, code) in subj_id:
                    T["teacher_subjects"].append({
                        "id": uid("ts", key, st, code), "school_id": SCHOOL_ID,
                        "teacher_id": t_id, "subject_id": subj_id[(st, code)], "priority": 1})
        return t_id

    lower_classes = [c for c in classes if c[1] == LOWER]
    upper_classes = [c for c in classes if c[1] == UPPER]

    # إسناد: (class_id, subject_code) -> teacher_key
    assign: dict[tuple[str, str], str] = {}

    def give(key: str, cls: list[tuple], code: str) -> None:
        for c in cls:
            assign[(c[0], code)] = key

    # --- المعلمون المشتركون بين المرحلتين
    teacher("CONV", "لغة إنجليزية (محادثة)", [LOWER, UPPER], ["CON"])
    teacher("SWIM", "تربية بدنية (سباحة)", [LOWER, UPPER], ["SWM", "PE"])
    teacher("PE_S", "تربية بدنية", [LOWER, UPPER], ["PE"])
    teacher("ART_S", "تربية فنية", [LOWER, UPPER], ["ART"])

    # --- الأولية: معلم فصل لكل فصل (عربي، رياضيات، علوم، إسلامية، مهارات حياتية = 23)
    for c in lower_classes:
        k = f"HR_{c[2]}{c[3]}"
        teacher(k, "معلم صف", [LOWER], ["ARB", "MTH", "SCI", "ISL", "LIF"], target=23)
        for code in ("ARB", "MTH", "SCI", "ISL", "LIF"):
            assign[(c[0], code)] = k
        T["classrooms"][[r["id"] for r in T["classrooms"]].index(c[0])]["homeroom_teacher_id"] = teachers[k]["id"]

    for i in range(3):
        teacher(f"ENG_L{i}", "لغة إنجليزية", [LOWER], ["ENG"], target=20)
        give(f"ENG_L{i}", lower_classes[i * 5:(i + 1) * 5], "ENG")
    give("CONV", lower_classes, "CON")                       # 15
    give("SWIM", lower_classes, "SWM")                       # 15
    teacher("PE_L", "تربية بدنية", [LOWER], ["PE"], target=16)
    give("PE_S", lower_classes[:7], "PE")                    # 14
    give("PE_L", lower_classes[7:], "PE")                    # 16
    teacher("ART_L", "تربية فنية", [LOWER], ["ART"], target=20)
    give("ART_S", lower_classes[:5], "ART")                  # 10
    give("ART_L", lower_classes[5:], "ART")                  # 20
    teacher("STC_L1", "علوم", [LOWER], ["STC", "SCI"], target=16)
    teacher("STC_L2", "علوم", [LOWER], ["STC", "SCI"], target=14)
    give("STC_L1", lower_classes[:8], "STC")                 # 16
    give("STC_L2", lower_classes[8:], "STC")                 # 14

    # --- العليا: معلمو تخصص
    def spread(prefix: str, spec: str, codes: list[str], per_teacher: int, cls: list[tuple],
               target: int = 24) -> None:
        chunks = [cls[i:i + per_teacher] for i in range(0, len(cls), per_teacher)]
        for j, chunk in enumerate(chunks):
            key = f"{prefix}{j}"
            load = sum(_subject_periods(code, UPPER, c[2])[0] for c in chunk for code in codes)
            teacher(key, spec, [UPPER], codes, target=max(load, 6))
            for code in codes:
                give(key, chunk, code)

    spread("ENG_U", "لغة إنجليزية", ["ENG"], 6, upper_classes)          # 3 × 24
    spread("ARB_U", "لغة عربية", ["ARB"], 4, upper_classes)             # 4×20 + 10
    spread("ISL_U", "دراسات إسلامية", ["ISL"], 6, upper_classes)        # 3 × 24
    spread("SOC_U", "اجتماعيات", ["SOC", "LIF"], 6, upper_classes)      # 3 × 18
    spread("MTH_U", "رياضيات", ["MTH"], 4, upper_classes)               # 4×20 + 10
    spread("MTE_U", "رياضيات (إنجليزي)", ["MTE"], 9, upper_classes)     # 2 × 18
    spread("SCI_U", "علوم", ["SCI"], 6, upper_classes)                  # 3 × 18
    spread("SCE_U", "علوم (إنجليزي)", ["SCE"], 9, upper_classes)        # 2 × 18
    spread("STC_U", "علوم وتكنولوجيا", ["STC"], 6, upper_classes)       # 3 × 12
    teacher("CONV_U", "لغة إنجليزية (محادثة)", [UPPER], ["CON"], target=10)
    give("CONV", upper_classes[:8], "CON")                              # 8  → CONV = 23
    give("CONV_U", upper_classes[8:], "CON")                            # 10
    teacher("DIG_U", "حاسب آلي", [UPPER], ["DIG", "ART"], target=24)
    give("DIG_U", upper_classes, "DIG")                                 # 18
    give("ART_S", upper_classes[:12], "ART")                            # 12 → ART_S = 22
    give("DIG_U", upper_classes[12:], "ART")                            # 6  → DIG_U = 24
    grade4 = [c for c in upper_classes if c[2] == 4]
    grade56 = [c for c in upper_classes if c[2] > 4]
    give("SWIM", grade4, "SWM")                                         # 6 → SWIM = 21
    give("PE_S", grade4, "PE")                                          # 6 → PE_S = 20
    teacher("PE_U", "تربية بدنية", [UPPER], ["PE"], target=24)
    give("PE_U", grade56, "PE")                                         # 24

    # ----------------------------------------------------------------- الاحتياج والإسناد
    for cid, sid, grade, _s in classes:
        total = 0
        for code, *_ in SUBJECTS:
            n, dbl = _subject_periods(code, sid, grade)
            if n == 0:
                continue
            total += n
            key = assign[(cid, code)]
            T["class_subject_requirements"].append({
                "id": uid("req", cid, code), "school_id": SCHOOL_ID, "classroom_id": cid,
                "subject_id": subj_id[(sid, code)], "weekly_periods": n, "double_periods": dbl,
                "teacher_id": teachers[key]["id"], "lock_teacher": True,
            })
        assert total == 35, (cid, total)

    # تحديث النصاب المستهدف ليطابق الإسناد الفعلي
    load = defaultdict(int)
    for r in T["class_subject_requirements"]:
        load[r["teacher_id"]] += r["weekly_periods"]
    for t in T["teachers"]:
        t["weekly_load_target"] = load[t["id"]]
        t["weekly_load_max"] = max(load[t["id"]], 24)

    # ----------------------------------------------------------------- القواعد
    rules = [
        # code, name, hard, weight, params
        ("teacher_no_overlap", "عدم وجود المعلم في حصتين في الوقت نفسه", True, 0, {}),
        ("class_no_overlap", "عدم وجود الفصل في حصتين في الوقت نفسه", True, 0, {}),
        ("room_no_overlap", "عدم استخدام الغرفة لحصتين في الوقت نفسه", True, 0, {}),
        ("teacher_qualified", "إسناد المادة لمعلم مؤهل فقط", True, 0, {}),
        ("teacher_max_load", "عدم تجاوز النصاب المعتمد", True, 0, {}),
        ("teacher_availability", "احترام أوقات عدم التوفر", True, 0, {}),
        ("double_periods", "الحصص المتصلة في حصتين متجاورتين دون فاصل", True, 0, {}),
        ("teacher_daily_max", "الحد الأعلى للحصص اليومية", True, 0, {}),
        ("duty_no_overlap", "عدم تعارض المناوبة مع حصة أو مناوبة أخرى", True, 0, {}),
        ("duty_requires_free_adjacent", "مناوب الفسحة متفرغ في الحصة السابقة واللاحقة", True, 0, {}),
        ("subject_max_per_day", "الحد الأعلى لحصص المادة في اليوم للفصل", True, 0, {}),
        ("avoid_three_consecutive", "تجنب ثلاث حصص متتالية للمعلم", False, 30, {"max_consecutive": 2}),
        ("minimize_gaps", "تقليل الفجوات بين حصص المعلم", False, 8, {}),
        ("balance_week", "توزيع حصص المعلم بتوازن على الأسبوع", False, 10, {}),
        ("fair_last_periods", "توزيع الحصص الأخيرة بعدالة", False, 15, {}),
        ("fair_duties", "توزيع المناوبات بعدالة", False, 20, {}),
        ("avoid_heavy_day", "تجنب تكدس الحصص في يوم واحد", False, 10, {"heavy_threshold": 6}),
        ("spread_subject", "تجنب تقارب حصص المادة في أيام متتالية", False, 3, {}),
        ("teacher_preferences", "مراعاة تفضيلات المعلمين", False, 1, {}),
        ("minimize_stage_switch", "تقليل تنقل المعلم بين المراحل في اليوم", False, 6, {}),
        ("avoid_lesson_duty_lesson", "تجنب حصة ثم مناوبة ثم حصة", False, 4, {}),
        ("vary_subject_periods", "تنويع أوقات المادة خلال الأسبوع (بداية اليوم ووسطه وآخره)", False, 6, {}),
        # معطّلة افتراضيًا: تثبّت مادة معلم الفصل في الحصة الأولى كل يوم
        ("homeroom_early", "حصص معلم الفصل في بداية اليوم (الأولية)", False, 2, {"disabled": True}),
    ]
    for code, name, hard, weight, params in rules:
        T["scheduling_rules"].append({
            "id": uid("rule", code), "school_id": SCHOOL_ID, "academic_year_id": YEAR_ID,
            "code": code, "name": name, "is_hard": hard, "is_enabled": not params.get("disabled"),
            "weight": weight, "params": {k: v for k, v in params.items() if k != "disabled"},
        })

    # ----------------------------------------------------------------- المناوبات (من نموذج المدرسة)
    duty_spec = {
        LOWER: {
            "periods": [
                ("start", "start_of_day", "مناوبة بداية الدوام", "06:30", "07:15", 0, None, None),
                ("break", "break", "مناوبة الفسحة", "08:45", "09:10", 5, 2, 3),
                ("end", "end_of_day", "مناوبة نهاية الدوام", "13:05", "13:45", 0, None, None),
                ("bus", "end_of_day", "خروج طلاب الباصات", "12:55", "13:45", 0, None, None),
            ],
            "locations": [
                ("start", "مناوبة بداية الدوام", ["بوابة الساحة الداخلية"]),
                ("break", "الساحة الداخلية", ["بوابة الساحة", "جناح أول", "جناح أول بجوار المرشد",
                                             "منتصف الساحة (1)", "منتصف الساحة (2)", "جناح ثالث",
                                             "جناح ثالث بجوار الوكيل"]),
                ("break", "المقصف", ["مقصف أولية (1)", "مقصف أولية (2)"]),
                ("end", "مناوبة نهاية الدوام", ["البوابة الرئيسية", "البوابة الداخلية", "منتصف الساحة"]),
                ("bus", "مناوبة نهاية الدوام", ["مسؤول خروج طلاب الباصات"]),
            ],
            "instructions": [
                "يتواجد مناوبو الفترة الصباحية من الساعة 6:30ص لمتابعة دخول الطلاب إلى المدرسة.",
                "على المناوب المتفرغ الحصة الثانية التواجد في موقع مناوبته قبل بداية الفسحة بخمس دقائق.",
                "على جميع معلمي الحصة الثانية الذهاب بطابور طلاب الفصل إلى الساحة الداخلية مع بداية الفسحة.",
                "على جميع المناوبين توجيه الطلاب إلى المحافظة على النظافة.",
                "على المناوب المتفرغ الحصة الثالثة التواجد في الساحة حتى انصراف جميع الطلاب إلى الفصول.",
                "على مسؤول خروج الباصات التواجد أمام بوابة نزول الباصات الساعة 12:55م.",
                "المناوبون نهاية الدوام يتواجدون أمام البوابة وفي الساحة الساعة 1:05م حتى 1:45م.",
            ],
            "title": "مناوبات بداية ونهاية الدوام وفسحة الصفوف الأولية",
        },
        UPPER: {
            "periods": [
                ("start", "start_of_day", "مناوبة بداية الدوام", "06:30", "07:15", 0, None, None),
                ("break", "break", "مناوبة الفسحة", "09:35", "10:05", 5, 3, 4),
                ("end", "end_of_day", "مناوبة نهاية الدوام", "13:40", "14:05", 0, None, None),
            ],
            "locations": [
                ("start", "مناوبة بداية الدوام", ["البوابة الرئيسية"]),
                ("break", "الملعب الخارجي", ["بوابة الساحة", "بوابة القاعة", "الملعب الكبير يمين",
                                            "الملعب الكبير يسار", "الملعب الصغير يمين", "الملعب الصغير يسار"]),
                ("break", "المقصف", ["مقصف عليا (1)", "مقصف عليا (2)"]),
                ("end", "مناوبة نهاية الدوام", ["البوابة الرئيسية", "بوابة الساحة", "الساحة الداخلية"]),
            ],
            "instructions": [
                "يتواجد مناوبو الفترة الصباحية من الساعة 6:30ص لمتابعة دخول الطلاب إلى المدرسة.",
                "على المناوب المتفرغ الحصة الثالثة التواجد في موقع مناوبته قبل بداية الفسحة بخمس دقائق.",
                "على جميع معلمي الحصة الثالثة الذهاب بطابور طلاب الفصل إلى الساحة مع بداية الفسحة.",
                "على مناوبي الفسحة متابعة الطلاب في نظافة الساحة أثناء الفسحة.",
                "على المناوب المتفرغ الحصة الرابعة التواجد في الساحة حتى انصراف جميع الطلاب إلى الفصول.",
                "المناوبون نهاية الدوام يتواجدون أمام البوابة الساعة 1:40م والانصراف مع آخر طالب بالمرحلة.",
            ],
            "title": "مناوبات بداية ونهاية الدوام وفسحة الصفوف العليا",
        },
    }
    for sid, spec in duty_spec.items():
        dp_ids = {}
        for order, (key, kind, name, st, en, before, free_b, free_a) in enumerate(spec["periods"]):
            dp = uid("dp", sid, key)
            dp_ids[key] = (dp, free_b, free_a)
            T["duty_periods"].append({
                "id": dp, "school_id": SCHOOL_ID, "stage_id": sid, "kind": kind, "name": name,
                "start_time": st, "end_time": en, "report_minutes_before": before, "sort_order": order,
            })
        order = 0
        for key, group, locs in spec["locations"]:
            for loc in locs:
                order += 1
                lid = uid("dl", sid, group, loc)
                T["duty_locations"].append({"id": lid, "school_id": SCHOOL_ID, "stage_id": sid,
                                            "group_name": group, "name": loc, "sort_order": order})
                dp, fb, fa = dp_ids[key]
                T["duty_requirements"].append({
                    "id": uid("dr", lid, dp), "school_id": SCHOOL_ID, "duty_location_id": lid,
                    "duty_period_id": dp, "weekdays": WEEKDAYS, "frequency": "daily",
                    "teachers_needed": 1, "require_free_period_before": fb,
                    "require_free_period_after": fa,
                })
        T["duty_sheets"].append({
            "id": uid("sheet", sid), "school_id": SCHOOL_ID, "stage_id": sid,
            "academic_term_id": TERM_ID, "title": spec["title"],
            "supervisors": "المشرف: أ/ ............ – أ/ ............",
            "instructions": spec["instructions"],
        })

    return dict(T)


if __name__ == "__main__":
    data = build()
    for k, v in data.items():
        print(f"{k:32s} {len(v)}")
