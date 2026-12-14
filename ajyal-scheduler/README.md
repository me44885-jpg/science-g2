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

# 3) الواجهة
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
npx supabase test db                                   # pgTAP: القيود، كشف التعارض، RLS، الإدخال والاستيراد
cd apps/web && npm test                                # اختبارات الوحدة (Vitest)
npx next build && npx next start &
npm run e2e                                            # تكامل عبر المتصفح (المرحلتان 1 و2)
```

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
