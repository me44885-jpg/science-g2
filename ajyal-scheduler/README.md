# جدول أجيال المواهب — Ajyal Al Mawahib Scheduler

نظام لإدارة الجداول المدرسية والمناوبات الذكية لمدارس أجيال المواهب.

- التصميم: [`docs/01-architecture-and-plan.md`](docs/01-architecture-and-plan.md)
- ما استُخلص من نماذج المدرسة: [`docs/02-findings-from-samples.md`](docs/02-findings-from-samples.md)
- تقارير المراحل: [`docs/03-phase-reports.md`](docs/03-phase-reports.md)

## التشغيل محليًا

المتطلبات: Node 22 وDocker وPython 3.12+.

```bash
# 1) قاعدة البيانات (Supabase محلي: الجداول + RLS + بيانات تجريبية)
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta
npx supabase status            # يعرض المفاتيح المحلية

# 2) حسابات تجريبية للأدوار الثلاثة
SUPABASE_SERVICE_ROLE_KEY=<من status> node scripts/create-demo-users.mjs

# 3) محرك الجدولة (Python + OR-Tools)
cd services/engine
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn ajyal_engine.api:app --host 127.0.0.1 --port 8000 &
cd ../..

# 4) الواجهة
cd apps/web
cp .env.example .env.local     # ضع المفاتيح من status
npm install && npm run dev     # http://localhost:3000
```

| الدور | البريد | كلمة المرور (محلي فقط) |
|---|---|---|
| مدير النظام | admin@ajyal.local | Admin#2026 |
| مسؤول الجدولة | scheduler@ajyal.local | Sched#2026 |
| مشاهد | viewer@ajyal.local | Viewer#2026 |

## الاختبارات

```bash
npx supabase test db                                   # pgTAP: القيود، كشف التعارض، RLS، الإدخال والاستيراد، حفظ نتيجة المحرك
cd services/engine && .venv/bin/python -m pytest       # المحرك: كل قيد إلزامي، مدارس عشوائية بمدقق مستقل، المدرسة التجريبية كاملة
cd apps/web && npm test                                # اختبارات الوحدة (Vitest)
npx next build && npx next start &
npm run e2e                                            # تكامل عبر المتصفح (المراحل 1 و2 و3؛ المرحلة 3 تحتاج المحرك يعمل)
```

## محرك الجدولة

خدمة مستقلة (FastAPI) بلا حالة دائمة: الواجهة ترسل صفوف قاعدة البيانات كما هي، والمحرك يبني النموذج ويحله ويعيد النتيجة، ثم تحفظها قاعدة البيانات دفعة واحدة (`save_run_result`) بعد فحص مستقل للتعارضات.

| المسار | الوظيفة |
|---|---|
| `GET /health` | حالة المحرك |
| `POST /preflight` | فحص سعة سريع (ثوانٍ) برسائل عربية واقتراحات |
| `POST /jobs` ثم `GET /jobs/{id}` | تشغيل الحل في الخلفية ومتابعة التقدم |

- `ENGINE_URL` في `apps/web/.env.local` يشير إلى المحرك. لحمايته عند نشره على خادم ضع `ENGINE_API_KEY` في بيئة المحرك والواجهة معًا.
- المحرك يستخدم كل أنوية المعالج؛ المهام تُنفذ واحدة تلو الأخرى. للمدرسة التجريبية (33 فصلًا، 58 معلمًا، 1155 حصة، 130 مناوبة) يظهر أول حل صحيح خلال نحو 15 ثانية، ثم تتحسن العدالة كلما طالت المهلة.
- الوحدات: `model.py` (بناء المسألة من الصفوف)، `preflight.py` (الفحص المسبق)، `solver.py` (نموذج CP-SAT والتشخيص)، `validate.py` (مدقق مستقل)، `fairness.py` (العدالة).

## استيراد وتصدير Excel (اختياري)

صفحة «استيراد وتصدير Excel» (للمدير ومسؤول الجدولة):
- **تنزيل قالب فارغ** أو **تصدير البيانات الحالية** بالصيغة نفسها، فيمكن التعديل عليها وإعادة رفعها.
- عند الرفع تظهر معاينة لكل صف (جديد / تحديث / خطأ) مع سبب كل خطأ، ويمكن تصحيح الخلايا من المعاينة وإعادة التحقق.
- لا يُحفظ شيء قبل الضغط على «اعتماد الاستيراد»، والحفظ يتم في معاملة واحدة (كله أو لا شيء)، ولا يُحذف أي سجل حالي.

## البيانات التجريبية

`supabase/seed.sql` مولَّد من `services/engine/ajyal_engine/demo.py`
(`python3 services/engine/scripts/build_seed.py`). يطابق بنية المدرسة (15 فصلًا أولية، 18 عليا،
مواعيد الشتاء والصيف، المختبرات والمسبح، مواقع المناوبة) **بأسماء معلمين وهمية**، لأن هذا المستودع عام.
تُحذف من «الإعدادات ← حذف البيانات التجريبية». بيانات المدرسة الحقيقية لا تُرفع إلى المستودع
(المجلد `private-data/` مستثنى في `.gitignore`).
