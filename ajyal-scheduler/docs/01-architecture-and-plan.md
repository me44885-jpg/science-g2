# جدول أجيال المواهب — Ajyal Al Mawahib Scheduler
## وثيقة التصميم والبنية (المرحلة 0 — للاعتماد قبل كتابة الكود)

> الحالة: **مسودة للاعتماد**. لن يبدأ التنفيذ الفعلي إلا بعد اعتماد هذه الوثيقة واستلام نماذج الجدول الحالي ومواعيد الحصص.

---

## 1. Architecture Overview

```mermaid
flowchart LR
  subgraph Browser["المتصفح (RTL عربي)"]
    UI["Next.js App Router<br/>TypeScript + Tailwind + shadcn/ui<br/>RHF + Zod · Zustand · Recharts · dnd-kit"]
  end

  subgraph Web["Next.js Server"]
    SA["Server Actions / Route Handlers<br/>(CRUD + تحقق Zod)"]
    VAL["Validator مشترك<br/>(فحص التعديل اليدوي فورًا)"]
  end

  subgraph SB["Supabase"]
    AUTH["Supabase Auth"]
    PG[("PostgreSQL<br/>+ RLS + Triggers<br/>+ audit_logs")]
    ST["Storage<br/>(شعار المدرسة، ملفات الاستيراد/التصدير)"]
  end

  subgraph ENG["Scheduling Engine — Python"]
    API["FastAPI"]
    PRE["Pre-flight Analyzer<br/>(فحص السعة والجدوى قبل الحل)"]
    CP["CP-SAT Model Builder<br/>(OR-Tools)"]
    DIAG["Infeasibility Diagnoser<br/>(Assumptions + Unsat Core)"]
    FAIR["Fairness Scorer"]
    XL["openpyxl (Excel)"]
    PDF["ReportLab + arabic-reshaper + python-bidi (PDF)"]
  end

  UI -- "Auth (JWT)" --> AUTH
  UI --> SA --> PG
  UI --> VAL
  SA -- "POST /solve (JWT + run_id)" --> API
  API --> PRE --> CP --> DIAG
  CP --> FAIR
  API -- "service role: قراءة اللقطة وكتابة النتائج" --> PG
  UI -- "Realtime: تقدم schedule_runs" --> PG
  API --> XL & PDF --> ST
```

### مبادئ البنية
| المبدأ | التطبيق |
|---|---|
| فصل الطبقات | الواجهة لا تحتوي منطق جدولة؛ المحرك لا يحتوي واجهات؛ قاعدة البيانات هي مصدر الحقيقة الوحيد. |
| لقطة ثابتة للحل (Snapshot) | عند الضغط على «إنشاء الجدول» تُجمَّد البيانات في `schedule_runs.input_snapshot` (JSONB) فلا يتأثر الحل بتعديلات أثناء التشغيل، ويمكن إعادة إنتاج أي حل لاحقًا. |
| لا شيء ثابت في الكود | أوقات الحصص، الأيام، الفسح، أوزان القيود التفضيلية، وقت الانتقال بين المراحل — كلها في الجداول (`periods`, `stage_days`, `scheduling_rules`). |
| الوقت الحقيقي لا رقم الحصة | لأن مواعيد الأولية تختلف عن العليا، يُكشف تعارض المعلم المشترك بمقارنة **دقائق البداية والنهاية الفعلية**، لا بمقارنة «الحصة 3 مع الحصة 3». |
| مدقق واحد بلغتين | قواعد التحقق الإلزامية مكتوبة مرة كمواصفة، ومنفذة في Python (المحرك) وTypeScript (التعديل اليدوي الفوري)، مع اختبارات مشتركة بنفس الحالات (golden fixtures) لضمان التطابق. |
| تتبع كامل | Trigger عام في Postgres يكتب كل INSERT/UPDATE/DELETE على الجداول الحساسة في `audit_logs` مع المستخدم والقيم قبل/بعد. |
| الإصدارات لا تُكتب فوقها | كل تشغيل ينتج `schedule_version` جديدًا؛ الاعتماد يغير الحالة فقط؛ الاستعادة تنسخ إلى إصدار جديد. |

### تدفق إنشاء الجدول
1. المستخدم يضغط «إنشاء الجدول الذكي» → Server Action ينشئ `schedule_runs` بحالة `queued` ويحفظ اللقطة.
2. يُستدعى `POST /solve` في FastAPI (مهمة خلفية) → الحالة `running` + نسبة تقدم عبر Supabase Realtime.
3. **Pre-flight**: فحوص سريعة بدون solver (مثال: حصص الفصل المطلوبة > الخانات المتاحة؛ نصاب مطلوب لمادة > مجموع أنصبة المعلمين المؤهلين). إن وُجد خطأ قاطع → `infeasible` مع الأسباب فورًا.
4. **CP-SAT** يبني النموذج ويحله بحد زمني (افتراضي 120 ث قابل للتعديل) مع عدة workers.
5. النتيجة: `complete` / `complete_with_warnings` / `infeasible` → كتابة `schedule_entries`, `duty_assignments`, `schedule_issues`, ودرجات العدالة.
6. الواجهة تعرض النتيجة؛ المسؤول يعدل يدويًا ثم يعتمد.

---

## 2. Database ERD

```mermaid
erDiagram
  schools ||--o{ academic_years : has
  schools ||--o{ teachers : employs
  schools ||--o{ user_profiles : has
  academic_years ||--o{ stages : defines
  stages ||--o{ stage_days : "أيام الدراسة"
  stage_days ||--o{ periods : "حصص/فسح/مناوبة"
  stages ||--o{ classrooms : contains
  stages ||--o{ subjects : offers
  teachers ||--o{ teacher_stage_assignments : "يعمل في"
  stages ||--o{ teacher_stage_assignments : ""
  teachers ||--o{ teacher_subjects : "مؤهل لـ"
  subjects ||--o{ teacher_subjects : ""
  classrooms ||--o{ class_subject_requirements : needs
  subjects ||--o{ class_subject_requirements : ""
  teachers |o--o{ class_subject_requirements : "مسند إلى"
  teachers ||--o{ teacher_availability : "غير متاح"
  teachers ||--o{ teacher_preferences : prefers
  academic_years ||--o{ scheduling_rules : configures
  academic_years ||--o{ duty_locations : has
  duty_locations ||--o{ duty_requirements : needs
  duty_periods ||--o{ duty_requirements : ""
  stages ||--o{ duty_periods : ""
  academic_years ||--o{ schedule_runs : runs
  schedule_runs ||--o| schedule_versions : produces
  schedule_versions ||--o{ schedule_entries : contains
  schedule_versions ||--o{ duty_assignments : contains
  schedule_versions ||--o{ schedule_issues : reports
  schedule_versions ||--o{ schedule_change_log : "سجل تعديل يدوي"
  user_profiles }o--|| roles : has
  user_profiles ||--o{ user_permissions : overrides
```

### تفاصيل الجداول الرئيسية (مختصر)
كل جدول: `id uuid pk default gen_random_uuid()`, `created_at`, `updated_at`, `created_by` + `school_id` (للعزل عبر RLS).

| الجدول | الحقول المهمة | قيود/فهارس |
|---|---|---|
| `schools` | name, logo_path, settings jsonb | |
| `academic_years` | school_id, name ("1447هـ"), starts_on, ends_on, is_current | unique(school_id, name); جزئي: واحد فقط `is_current` |
| `stages` | academic_year_id, code (`primary_lower`/`primary_upper`/`middle`/`secondary`), name, sort_order, transition_minutes_default | unique(academic_year_id, code) |
| `stage_days` | stage_id, weekday (0=الأحد..4=الخميس), day_start, day_end, is_active | unique(stage_id, weekday) |
| `periods` | stage_day_id, kind (`lesson`/`break`/`prayer`/`duty_window`/`blocked`), index_in_day, label, start_time, end_time | check(end>start)؛ exclusion constraint يمنع تداخل فترتين في نفس اليوم والمرحلة |
| `teachers` | school_id, employee_code (فريد), full_name, specialization, weekly_load_target, weekly_load_max, daily_max, daily_min, can_do_duty, duty_stage_override_id, notes, is_active | unique(school_id, employee_code) — **سجل واحد للمعلم على مستوى المدرسة** |
| `teacher_stage_assignments` | teacher_id, stage_id, academic_year_id | unique(teacher_id, stage_id) |
| `subjects` | stage_id, code, name, specialization, default_weekly_periods, double_periods_per_week, allow_last_period, requires_lab | unique(stage_id, code) |
| `teacher_subjects` | teacher_id, subject_id, priority | unique(teacher_id, subject_id) |
| `classrooms` | stage_id, grade (1..12), section, code, name, student_count | unique(stage_id, code) |
| `class_subject_requirements` | classroom_id, subject_id, weekly_periods, double_periods, teacher_id (nullable = يختار المحرك), lock_teacher bool | unique(classroom_id, subject_id)؛ trigger يتحقق أن المعلم مؤهل للمادة |
| `teacher_availability` | teacher_id, weekday, start_time, end_time, reason, hard bool | |
| `teacher_preferences` | teacher_id, kind (`avoid_day`/`avoid_first`/`avoid_last`/`prefer_compact`…), value jsonb, weight | |
| `scheduling_rules` | academic_year_id, code, is_hard, weight, params jsonb, is_enabled | مثال: `max_consecutive=2 (weight 50)`, `transition_minutes=10` |
| `duty_locations` | academic_year_id, name, stage_ids uuid[] | |
| `duty_periods` | stage_id, kind (`start_of_day`/`break`/`end_of_day`), weekday, start_time, end_time | |
| `duty_requirements` | duty_location_id, duty_period_id, teachers_needed, frequency (`daily`/`weekly`), excluded_teacher_ids uuid[] | |
| `schedule_runs` | academic_year_id, status (`queued`/`running`/`complete`/`complete_with_warnings`/`infeasible`/`failed`), input_snapshot jsonb, params jsonb, started_at, finished_at, solver_stats jsonb, objective, fairness_score | |
| `schedule_versions` | academic_year_id, run_id, parent_version_id, name ("الجدول الأول"، "جدول الاختبارات"...), kind, status (`draft`/`approved`/`archived`), valid_from, valid_to, approved_by, approved_at | جزئي: إصدار معتمد واحد فعّال لكل فترة |
| `schedule_entries` | version_id, classroom_id, subject_id, teacher_id, period_id, block_id (لربط الحصتين المتصلتين), is_locked, overridden bool | unique(version_id, classroom_id, period_id)؛ trigger/exclusion يمنع المعلم في فترتين متداخلتين زمنيًا داخل الإصدار |
| `duty_assignments` | version_id, duty_requirement_id, teacher_id, weekday | unique(version_id, teacher_id, duty_period, weekday) |
| `schedule_issues` | version_id/run_id, severity (`hard`/`soft`/`info`), code, message_ar, entity refs jsonb, suggestion_ar | |
| `schedule_change_log` | version_id, actor, action, before jsonb, after jsonb, override_reason | يدعم Undo/Redo والمقارنة |
| `audit_logs` | table_name, row_id, action, old jsonb, new jsonb, actor, at | يكتب بالـ trigger فقط |
| `roles` / `user_profiles` / `user_permissions` | `admin`, `scheduler`, `viewer` + صلاحيات دقيقة اختيارية | |

### RLS (ملخص)
- كل جدول يقيد بـ `school_id = auth_school_id()`.
- `viewer`: SELECT فقط، وعلى `schedule_versions/entries/duty_assignments` فقط حيث `status='approved'`.
- `scheduler`: CRUD على بيانات الإدخال والمسودات؛ لا يعتمد الجدول ولا يدير المستخدمين.
- `admin`: كل شيء + الاعتماد + تجاوز قيد إلزامي (مع إلزامية `override_reason` في السجل).
- المحرك يستخدم service role من الخادم فقط، ولا يُكشف المفتاح للمتصفح.

---

## 3. هيكل المجلدات (Monorepo)

```
ajyal-scheduler/
├── apps/
│   └── web/                         # Next.js App Router
│       ├── app/
│       │   ├── (auth)/login/
│       │   ├── (dashboard)/
│       │   │   ├── page.tsx                 # لوحة التحكم
│       │   │   ├── stages/                  # المراحل + الأيام + أوقات الحصص
│       │   │   ├── teachers/[id]/           # المعلمون + التوفر + التفضيلات
│       │   │   ├── subjects/
│       │   │   ├── classrooms/
│       │   │   ├── loads/                   # الأنصبة والإسناد
│       │   │   ├── duties/                  # المناوبات
│       │   │   ├── generate/                # إنشاء الجدول + متابعة التقدم + التشخيص
│       │   │   ├── timetables/              # school | stage | class | teacher | duties
│       │   │   ├── versions/                # الإصدارات والمقارنة
│       │   │   ├── reports/
│       │   │   ├── import/                  # استيراد Excel بمعاينة
│       │   │   └── settings/                # المدرسة، الشعار، القواعد، المستخدمون
│       │   └── api/                         # route handlers (proxy للمحرك/التصدير)
│       ├── components/ (ui/ من shadcn، timetable/, forms/, charts/)
│       ├── lib/ (supabase/, validators/, schedule-rules/, i18n/)
│       ├── stores/ (zustand: editor-history, filters)
│       └── tests/ (vitest + playwright)
├── services/
│   └── engine/                      # Python FastAPI
│       ├── app/
│       │   ├── main.py, api/, auth.py
│       │   ├── domain/        # dataclasses: Slot, Lesson, Teacher, DutySlot...
│       │   ├── loader.py      # snapshot → domain
│       │   ├── preflight.py
│       │   ├── model/         # builder.py, hard.py, soft.py, duties.py
│       │   ├── diagnose.py    # unsat core → رسائل عربية + اقتراحات
│       │   ├── fairness.py
│       │   ├── validate.py    # مدقق مستقل يعيد فحص أي جدول (يُستخدم في الاختبارات أيضًا)
│       │   └── export/        # excel.py (openpyxl), pdf.py (ReportLab + خط عربي)
│       └── tests/ (pytest + fixtures)
├── packages/
│   └── shared/                      # أنواع TS مولدة من Supabase + مواصفة القواعد + golden fixtures
├── supabase/
│   ├── migrations/                  # SQL مرقّم
│   ├── seed/                        # بيانات تجريبية واقعية (قابلة للحذف بأمر واحد)
│   └── tests/                       # pgTAP لاختبار RLS والقيود
├── docs/                            # هذه الوثيقة + دليل الاستخدام
└── docker-compose.yml               # web + engine (+ supabase local)
```

---

## 4. آلية عمل محرك الجدولة (CP-SAT)

### 4.1 النمذجة الزمنية
- **Slot** = خانة حصة فعلية: (stage, weekday, period) ولها `start_min`, `end_min` بالدقائق من منتصف الليل.
- لكل معلم مشترك بين مرحلتين، نحسب مسبقًا **أزواج الخانات المتعارضة زمنيًا** عبر المراحل:
  خانتان تتعارضان إذا تداخلتا، أو إذا كانت الفجوة بينهما < `transition_minutes` وكانتا في مرحلتين مختلفتين تتطلبان انتقالًا فعليًا.
- نجمع الخانات المتعارضة في **cliques** (خوارزمية sweep على خط الزمن) لتكون القيود قليلة وقوية: `Σ x ≤ 1` لكل clique.

### 4.2 المتغيرات
| المتغير | المعنى |
|---|---|
| `x[l, s] ∈ {0,1}` | الدرس l (وحدة من حصص مادة×فصل) يبدأ في الخانة s. الدرس المفرد يشغل خانة، والمتصل يشغل s و s+1 (يُولّد فقط حيث s و s+1 متجاوران دون فسحة بينهما). |
| `a[r, t] ∈ {0,1}` | (عند عدم تثبيت المعلم) المعلم t مسند لمتطلب r بالكامل — نفس المعلم لكل حصص المادة في الفصل. |
| `y[d, t] ∈ {0,1}` | المعلم t مكلف بخانة المناوبة d (موقع × فترة × يوم). |
| `occ[t, s]` | مساعد: المعلم t مشغول في الخانة s (حصة أو مناوبة). |

لتقليل حجم النموذج: الدروس المتطابقة لنفس (فصل، مادة) تُعامل كمجموعة بعدد مطلوب بدل متغيرات منفصلة لكل حصة، مع كسر التماثل.

### 4.3 القيود الإلزامية (Hard)
| # | القيد | الصياغة |
|---|---|---|
| 1 | المعلم لا يكون في حصتين معًا | لكل معلم ولكل clique زمني: `Σ occ ≤ 1` (يشمل المرحلتين — يحقق #8) |
| 2 | الفصل لا يكون في حصتين معًا | لكل فصل وخانة: `Σ x ≤ 1` |
| 3 | الأهلية | لا تُنشأ متغيرات `a[r,t]` إلا لمعلم موجود في `teacher_subjects` |
| 4 | عدد حصص المادة | `Σ_s x[r,s] = weekly_periods` (المتصلة تُحسب 2) |
| 5 | النصاب | `Σ حصص المعلم ≤ weekly_load_max` (إلا مع override معتمد في القواعد) |
| 6 | عدم التوفر | `x = 0` للخانات المتقاطعة مع `teacher_availability.hard` |
| 7 | أيام وفترات الدوام | لا تُنشأ متغيرات إلا لخانات `kind='lesson'` في أيام نشطة |
| 9 | الفسح | تلقائي من #7، والحصة المتصلة لا تعبر فسحة |
| 10 | الحصص المتصلة | متغير البدء المزدوج يشغل s و next(s) معًا |
| 11–13 | المناوبات | `Σ y ≤ 1` لكل معلم في نفس الفترة؛ `y + occ_lesson ≤ 1` عند التداخل الزمني؛ `Σ_t y[d,t] = teachers_needed`؛ المستثنون `y=0` |
| + | حد يومي | `Σ حصص اليوم ≤ daily_max` و `≥ daily_min` إن وُجد |

### 4.4 القيود التفضيلية (Soft) — دالة الهدف
`minimize Σ weight_k × penalty_k` والأوزان من `scheduling_rules` (قابلة للتعديل من الواجهة):

| القيد | العقوبة |
|---|---|
| 3 حصص متتالية | متغير `c3[t,day,k] ≥ occ_k + occ_k+1 + occ_k+2 − 2` |
| الفجوات | لكل معلم/يوم: (آخر حصة − أول حصة + 1) − عدد الحصص |
| توازن الأسبوع | `max_day − min_day` لعدد حصص المعلم |
| عدالة الحصص الأخيرة | تقليل `max − min` لعدد «الحصة الأخيرة» بين المعلمين (مُطبَّع بالنصاب) |
| عدالة المناوبات | تقليل `max − min` للمناوبات (مُطبَّع) |
| تكدس يومي | عقوبة إذا تجاوز اليوم المتوسط + 1 |
| تباعد حصص المادة | عقوبة على حصتين لنفس المادة في نفس اليوم للفصل (إلا المتصلة) |
| تفضيلات المعلم | عقوبة لكل تفضيل غير محقق × وزنه |
| التنقل بين المراحل | عدد مرات تغير المرحلة داخل اليوم |
| حصة ← مناوبة ← حصة | عقوبة عند هذا النمط |

### 4.5 المعلم المشترك
- كيان واحد في `teachers`؛ الربط بالمراحل عبر `teacher_stage_assignments`.
- كل قيوده (التعارض، النصاب، المناوبات، العدالة) تُبنى على مستوى المعلم لا المرحلة.
- **مرحلة المناوبة الافتراضية** = المرحلة ذات أعلى نصاب له؛ عند التعادل → `duty_stage_override_id` يختارها المسؤول، وإلا يظهر تحذير في Pre-flight يطلب الاختيار.

### 4.6 التعامل مع الاستحالة
1. **Pre-flight** (ثوانٍ): فحوص سعة واضحة تُرجع رسالة عربية مباشرة، مثل:
   «الفصل 4/أ يحتاج 33 حصة أسبوعيًا والمتاح 30 خانة» أو «مادة العلوم في المرحلة العليا تحتاج 48 حصة ومجموع أنصبة المؤهلين 40».
2. إن مر الفحص وكان النموذج غير قابل للحل: كل مجموعة قيود إلزامية تُربط بـ **assumption literal** (مثال: «عدم توفر المعلم س يوم الأحد»، «حد 6 حصص يوميًا لـ ص»). CP-SAT يعيد `SufficientAssumptionsForInfeasibility` → نحولها إلى قائمة مختصرة بالقيود المسببة + المعلمين/الفصول المتأثرة + اقتراحات (رفع الحد اليومي، إضافة معلم مؤهل، تخفيف عدم التوفر...).
3. حالة **مكتمل مع تحذيرات**: كل القيود الإلزامية محققة، وبعض التفضيلية لم تتحقق → تسجل في `schedule_issues` بشدة `soft`.
4. لا يُحفظ جدول يخالف قيدًا إلزاميًا أبدًا؛ المدقق المستقل `validate.py` يعيد فحص الناتج قبل الحفظ كحماية ثانية.

### 4.7 درجة العدالة
لكل معلم مؤشرات مطبّعة على نصابه: الحصص الأخيرة، المتتاليات، الفجوات، المناوبات، تباين التوزيع اليومي، أيام الضغط (≥ حد قابل للضبط)، التنقل بين المراحل.
- درجة المعلم = `100 − Σ w_i × z_i` حيث `z_i` انحراف المؤشر عن متوسط زملائه (مقصوص إلى [0,1]).
- درجة الجدول = متوسط درجات المعلمين − عقوبة على تباينها (حتى لا يخفي المتوسط ظلمًا لمعلم واحد).
- تُعرض كبطاقات + مخطط Recharts + تقرير قابل للتصدير.

### 4.8 التعديل اليدوي (Drag & Drop)
- عند السحب: المدقق TS يفحص فورًا (تعارض المعلم زمنيًا عبر المراحل، الفصل، الأهلية، المتصلة تُنقل كوحدة، المناوبة) ويلوّن الخانات المسموحة/الممنوعة قبل الإفلات.
- الإفلات المخالف لقيد إلزامي مرفوض؛ للمدير فقط زر «تجاوز إداري» يطلب سببًا ويُسجل.
- Undo/Redo عبر مكدس أوامر في Zustand + `schedule_change_log`؛ مقارنة قبل/بعد بتمييز الخانات المتغيرة.
- خيار «أعد التحسين حول تعديلاتي»: يثبت الخانات المقفلة (`is_locked`) ويعيد حل الباقي.

---

## 5. طريقة اختبار القيود

| الطبقة | الأداة | ما يُختبر |
|---|---|---|
| قاعدة البيانات | pgTAP | القيود الفريدة، منع تداخل الفترات، trigger الأهلية، RLS لكل دور (viewer لا يرى المسودات، scheduler لا يعتمد...) |
| المحرك — وحدات | pytest | كل قيد إلزامي بحالة صغيرة مصممة: (أ) حالة يجب أن تُحل، (ب) حالة مستحيلة عمدًا يجب أن تُرجع `infeasible` مع السبب الصحيح في unsat core |
| المحرك — خصائص | pytest + Hypothesis | توليد مدارس عشوائية صغيرة ← حل ← تمرير الناتج على `validate.py` المستقل: **صفر** مخالفات إلزامية دائمًا |
| تطابق المدققين | golden fixtures مشتركة | نفس الحالات تُمرر على مدقق Python ومدقق TS ويجب أن تتطابق النتائج |
| الواجهة — وحدات | Vitest + Testing Library | نماذج Zod، مكدس Undo/Redo، المدقق TS |
| تكامل/E2E | Playwright | إضافة معلم وربطه بمرحلتين، إنشاء جدول من البيانات التجريبية، سحب حصة لخانة متعارضة يُرفض، تصدير Excel/PDF وفتح الملف، تسجيل الدخول بكل دور |
| الأداء | سيناريو مدرسة كاملة (≈ 4 مراحل، 40 فصلًا، 80 معلمًا) | زمن الحل ضمن الحد، وجودة الهدف |

حالات اختبار إلزامية (من المتطلبات): معلم مشترك في الأولية والعليا بمواعيد مختلفة يُمنع من حصتين متداخلتين زمنيًا رغم اختلاف رقم الحصة؛ حصة علوم متصلة لا تعبر الفسحة؛ مناوبة الفسحة لا تُسند لمعلم لديه حصة متداخلة؛ نصاب يتجاوز الحد يُرفض؛ معلم غير مؤهل لا يُسند؛ بيانات مستحيلة تُرجع رسالة واضحة لا جدولًا ناقصًا.

---

## 6. خطة التنفيذ التفصيلية

| المرحلة | المخرجات | بوابة الاعتماد |
|---|---|---|
| **0. التصميم** (هذه الوثيقة) | البنية، ERD، الهيكل، المحرك، الاختبار | اعتمادك + نماذج الجدول الحالي |
| **1. البنية الأساسية** | Monorepo، migrations كاملة + RLS + audit trigger، Auth وأدوار، الهوية البصرية RTL، الـ Layout ولوحة التحكم (أرقام حقيقية من القاعدة)، الإعدادات والشعار | pgTAP + اختبار دخول بالأدوار الثلاثة |
| **2. إدخال البيانات** | صفحات المراحل والأيام وأوقات الحصص (محرر خط زمني)، المعلمون (مع الربط بعدة مراحل)، المواد، الفصول، الأنصبة (مطلوب/موزع/متبقٍ/زائد)، التوفر والتفضيلات، المناوبات، استيراد Excel بمعاينة وتصدير، بيانات تجريبية | E2E لكل صفحة CRUD |
| **3. محرك الجدولة** | FastAPI + Pre-flight + CP-SAT (حصص ومناوبات) + المعلم المشترك + العدالة + التشخيص | pytest + Hypothesis: صفر مخالفات |
| **4. العرض والتعديل** | عروض المدرسة/المرحلة/الفصل/المعلم/المناوبات، Drag & Drop مع تحقق، Undo/Redo، سجل، الإصدارات والمقارنة والاستعادة والاعتماد | E2E للتعديل والرفض والتجاوز |
| **5. التقارير** | Excel (openpyxl) وPDF (ReportLab بخط عربي ومحاذاة RTL) وطباعة CSS، تقارير الأنصبة/الأخيرة/العدالة/التعارضات/غير المسند — **بنفس شكل نماذجكم الحالية** | مقارنة بصرية مع نماذجكم |
| **6. الاختبار والتسليم** | تغطية شاملة، أداء، توثيق، دليل استخدام عربي مصور، Docker للتشغيل | تشغيل كامل على بيانات المدرسة |

في نهاية كل مرحلة: تقرير بما أُنجز، ما تبقى، ونتائج الاختبارات.

---

## 7. قرارات تحتاج اعتمادك

1. **نماذج الجدول الحالي ومواعيد الحصص** — لازمة لضبط مواعيد كل مرحلة، شكل جدول الفصل/المعلم/المناوبة، وتصميم ملفات Excel/PDF لتطابق ما تستخدمونه.
2. **مكان الكود**: المستودع الحالي `science-g2` موقع دروس علوم منشور على GitHub Pages. أقترح مستودعًا مستقلًا خاصًا `ajyal-scheduler`. (الوثيقة موضوعة مؤقتًا في مجلد مستقل هنا.)
3. **Supabase**: إنشاء مشروع جديد مخصص (يترتب عليه استخدام حسابك وربما تكلفة)، أم مشروع موجود؟ وفي مرحلة التطوير سأبني وأختبر على Supabase محليًا أولًا.
4. **استضافة المحرك (Python)**: يحتاج خادمًا يشغل Python (مثل Render/Fly.io/Railway أو خادم المدرسة) لأن Vercel لا يناسب حلًا يستغرق دقيقتين. الواجهة يمكن أن تكون على Vercel.
5. **عدد المعلمين والفصول التقريبي** لكل مرحلة، وهل المدرسة بنين/بنات أو المبنى واحد (يؤثر على وقت الانتقال بين المراحل).
