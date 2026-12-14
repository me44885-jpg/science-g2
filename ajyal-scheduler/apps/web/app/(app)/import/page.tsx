import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { getProfile } from "@/lib/auth";
import { ImportClient } from "./import-client";

export default async function ImportPage() {
  const p = await getProfile();
  if (!p.can_write) redirect("/");
  return (
    <>
      <PageHeader title="استيراد وتصدير Excel"
        description="ميزة اختيارية لإدخال البيانات الكبيرة دفعة واحدة. يعرض التطبيق معاينة كاملة قبل الحفظ، ولا يحذف أي بيانات حالية." />
      <ImportClient />
    </>
  );
}
