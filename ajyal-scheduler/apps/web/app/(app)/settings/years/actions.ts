"use server";
import { z } from "zod";
import { mutate, type ActionResult } from "@/lib/actions";

const isAdmin = (p: { role_code: string }) => p.role_code === "admin";
const yearSchema = z.object({
  name: z.string().trim().min(3, "اسم العام مطلوب، مثل 1448/1449هـ"),
  starts_on: z.iso.date("تاريخ البداية غير صحيح"),
  ends_on: z.iso.date("تاريخ النهاية غير صحيح"),
  copy_from: z.union([z.uuid(), z.literal("")]).optional(),
  make_current: z.string().optional(),
}).refine((d) => d.ends_on > d.starts_on, { message: "تاريخ النهاية يجب أن يكون بعد البداية" });

export async function createYear(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return mutate(fd, yearSchema, async (d, sb) => {
    const { data, error } = await sb.rpc("create_academic_year", {
      p_name: d.name, p_starts: d.starts_on, p_ends: d.ends_on,
      p_copy_from: d.copy_from || undefined, p_make_current: d.make_current === "on",
    });
    if (error) return { error };
    return { id: data as string };
  }, { permission: isAdmin, revalidate: ["/", "/settings/years"], success: "تم إنشاء العام الدراسي" });
}

export async function setCurrentYear(id: string): Promise<ActionResult> {
  return mutate({ id }, z.object({ id: z.uuid() }), async (d, sb) => {
    const { error } = await sb.rpc("set_current_year", { p_year: d.id });
    if (error) return { error };
  }, { permission: isAdmin, revalidate: ["/", "/settings/years"], success: "تم تعيين العام الحالي" });
}
