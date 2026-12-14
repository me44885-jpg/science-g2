"use client";
import { keepValues } from "@/components/crud/form-dialog";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { createUser, updateUser } from "./actions";

export type UserRow = { id: string; full_name: string; role_code: string; is_active: boolean; created_at: string };
const ROLE_LABEL: Record<string, string> = { admin: "مدير النظام", scheduler: "مسؤول الجدولة", viewer: "مشاهد" };

export function NewUserDialog() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createUser, {});
  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok) { toast.success(state.message); setOpen(false); }
  }, [state]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><UserPlus /> مستخدم جديد</Button></DialogTrigger>
      <DialogContent title="إضافة مستخدم" description="يُنشأ الحساب مفعّلًا ويستطيع الدخول مباشرة">
        <form method="post" onSubmit={keepValues(action)} className="space-y-4">
          <div className="space-y-2"><Label htmlFor="full_name">الاسم</Label><Input id="full_name" name="full_name" required /></div>
          <div className="space-y-2"><Label htmlFor="email">البريد الإلكتروني</Label><Input id="email" name="email" type="email" dir="ltr" required /></div>
          <div className="space-y-2"><Label htmlFor="password">كلمة مرور مؤقتة</Label><Input id="password" name="password" type="password" dir="ltr" minLength={8} required /></div>
          <div className="space-y-2">
            <Label htmlFor="role_code">الدور</Label>
            <NativeSelect id="role_code" name="role_code" defaultValue="viewer">
              <option value="viewer">مشاهد — عرض الجداول المعتمدة وطباعتها</option>
              <option value="scheduler">مسؤول الجدولة — البيانات والجداول والتقارير</option>
              <option value="admin">مدير النظام — تحكم كامل واعتماد</option>
            </NativeSelect>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <UserPlus />} إنشاء</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UsersTable({ users, meId }: { users: UserRow[]; meId: string }) {
  const [pending, start] = useTransition();
  const run = (id: string, patch: Parameters<typeof updateUser>[1]) => start(async () => {
    const r = await updateUser(id, patch);
    if (r.error) toast.error(r.error); else toast.success(r.message);
  });
  return (
    <Table>
      <THead><TR><TH>الاسم</TH><TH>الدور</TH><TH>الحالة</TH><TH>تاريخ الإضافة</TH><TH className="w-32" /></TR></THead>
      <TBody>
        {users.map((u) => (
          <TR key={u.id}>
            <TD className="font-medium">{u.full_name}{u.id === meId ? <Badge variant="muted" className="ms-2">أنت</Badge> : null}</TD>
            <TD>
              <NativeSelect aria-label="الدور" className="h-8 w-40" value={u.role_code} disabled={pending}
                onChange={(e) => run(u.id, { role_code: e.target.value })}>
                {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
            </TD>
            <TD>{u.is_active ? <Badge variant="success">مفعّل</Badge> : <Badge variant="muted">معطّل</Badge>}</TD>
            <TD className="tabular text-muted-foreground">{new Date(u.created_at).toLocaleDateString("ar-SA-u-nu-latn-ca-gregory")}</TD>
            <TD>
              {u.id !== meId ? (
                <Button size="sm" variant={u.is_active ? "outline" : "secondary"} disabled={pending}
                  onClick={() => run(u.id, { is_active: !u.is_active })}>{u.is_active ? "تعطيل" : "تفعيل"}</Button>
              ) : null}
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
