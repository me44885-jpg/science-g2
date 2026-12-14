import Image from "next/image";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentYear, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { logoUrl } from "@/lib/logo";
import { DemoDataButton, HeaderLogos, LogoForm, SchoolForm } from "./settings-forms";

export default async function SettingsPage() {
  const profile = await requirePermission((p) => p.role_code === "admin");
  const supabase = await createClient();
  const [{ data: school }, year] = await Promise.all([
    supabase.from("schools").select("name, short_name, logo_path, branding").eq("id", profile.school_id).single(),
    getCurrentYear(),
  ]);
  const branding = (school?.branding ?? {}) as Record<string, string> & { header_logos?: string[] };
  const logo = logoUrl(school?.logo_path);

  return (
    <>
      <PageHeader title="الإعدادات" description="بيانات المدرسة والهوية المستخدمة في الواجهة والجداول المطبوعة" />
      <Card>
        <CardHeader><CardTitle>بيانات المدرسة والترويسة</CardTitle></CardHeader>
        <CardContent><SchoolForm name={school?.name ?? ""} shortName={school?.short_name ?? null} branding={branding} /></CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>شعار المدرسة</CardTitle>
            <CardDescription>يظهر في الواجهة وفي زاوية الجداول المطبوعة</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-6">
            <div className="rounded-xl border bg-white p-3"><Image src={logo} alt="شعار المدرسة" width={96} height={96} unoptimized /></div>
            <LogoForm slot="school" label="رفع شعار جديد" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>شعارات إضافية للترويسة</CardTitle>
            <CardDescription>مثل شعار وزارة التعليم أو رؤية 2030، كما في نماذج المدرسة</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <HeaderLogos urls={(branding.header_logos ?? []).map(logoUrl)} raw={branding.header_logos ?? []} />
            <LogoForm slot="header" label="إضافة شعار" />
          </CardContent>
        </Card>
      </div>
      {year?.is_demo ? (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle>البيانات التجريبية</CardTitle>
            <CardDescription>العام «{year.name}» بيانات تجريبية بأسماء وهمية لتجربة النظام. احذفها قبل إدخال بيانات المدرسة الحقيقية.</CardDescription>
          </CardHeader>
          <CardContent><DemoDataButton /></CardContent>
        </Card>
      ) : null}
    </>
  );
}
