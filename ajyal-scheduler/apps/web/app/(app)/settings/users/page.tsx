import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NewUserDialog, UsersTable, type UserRow } from "./users-client";

const ROLES = [
  { code: "admin", name: "مدير النظام", items: ["التحكم الكامل", "إدارة المستخدمين والإعدادات", "إنشاء الجداول واعتمادها", "التجاوز الإداري للقيود"] },
  { code: "scheduler", name: "مسؤول الجدولة", items: ["إدخال البيانات والقيود", "إنشاء الجداول وتعديلها", "تصدير التقارير"] },
  { code: "viewer", name: "مشاهد", items: ["عرض الجداول المعتمدة فقط", "الطباعة دون تعديل"] },
];

export default async function UsersPage() {
  const me = await requirePermission((p) => p.can_manage_users);
  const supabase = await createClient();
  const { data } = await supabase.from("user_profiles").select("id, full_name, role_code, is_active, created_at").order("created_at");
  return (
    <>
      <PageHeader title="المستخدمون والصلاحيات" description="إدارة حسابات الدخول وأدوارها" actions={<NewUserDialog />} />
      <Card><CardContent className="p-0 pt-0"><UsersTable users={(data ?? []) as UserRow[]} meId={me.id} /></CardContent></Card>
      <div className="grid gap-4 md:grid-cols-3">
        {ROLES.map((r) => (
          <Card key={r.code}>
            <CardHeader><CardTitle>{r.name}</CardTitle></CardHeader>
            <CardContent><ul className="space-y-1 text-sm text-muted-foreground">{r.items.map((i) => <li key={i}>• {i}</li>)}</ul></CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
