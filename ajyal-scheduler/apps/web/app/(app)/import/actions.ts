"use server";
import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pgError } from "@/lib/actions";
import { readWorkbook } from "@/lib/excel/workbook";
import { validateSheets } from "@/lib/excel/validate";
import type { Preview, RawSheets } from "@/lib/excel/spec";

type Res = { error?: string; preview?: Preview; unknownSheets?: string[] };

/** ١) رفع الملف وقراءته ثم التحقق — لا يُحفظ شيء */
export async function uploadExcel(fd: FormData): Promise<Res> {
  const p = await getProfile();
  if (!p.can_write) return { error: "لا تملك صلاحية استيراد البيانات" };
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "اختر ملف Excel" };
  if (file.size > 5 * 1024 * 1024) return { error: "حجم الملف أكبر من 5 ميجابايت" };
  if (!/\.xlsx$/i.test(file.name)) return { error: "الصيغة المدعومة: ‎.xlsx" };
  try {
    const { sheets, missingHeaders, unknownSheets } = await readWorkbook(await file.arrayBuffer());
    if (!Object.keys(sheets).length) return { error: "لم يُعثر على أوراق معروفة. استخدم القالب من زر «تنزيل قالب فارغ»." };
    const { preview } = await validateSheets(sheets, missingHeaders);
    return { preview, unknownSheets };
  } catch {
    return { error: "تعذّرت قراءة الملف. تأكد أنه ملف Excel سليم بصيغة ‎.xlsx" };
  }
}

/** ٢) إعادة التحقق بعد تصحيح الخلايا من المعاينة */
export async function revalidateRows(sheets: RawSheets): Promise<Res> {
  const p = await getProfile();
  if (!p.can_write) return { error: "لا تملك صلاحية استيراد البيانات" };
  const { preview } = await validateSheets(sheets);
  return { preview };
}

/** ٣) الحفظ بعد موافقة المستخدم: يُعاد التحقق على الخادم، وتُحفظ الصفوف السليمة فقط في معاملة واحدة */
export async function commitImport(sheets: RawSheets, skipErrors: boolean): Promise<{ error?: string; message?: string; stats?: Record<string, { new: number; updated: number }> }> {
  const p = await getProfile();
  if (!p.can_write) return { error: "لا تملك صلاحية استيراد البيانات" };
  const { preview, payload } = await validateSheets(sheets);
  if (!preview.ok && !skipErrors) return { error: "توجد صفوف بها أخطاء. صححها أو اختر تخطيها." };
  const total = Object.values(payload).reduce((a, x) => a + x.length, 0);
  if (!total) return { error: "لا توجد صفوف سليمة للاستيراد" };
  const sb = await createClient();
  const { data, error } = await sb.rpc("import_data", { p: JSON.parse(JSON.stringify(payload)) });
  if (error) return { error: pgError(error) };
  for (const path of ["/", "/teachers", "/subjects", "/classrooms", "/loads", "/import"]) revalidatePath(path);
  return { message: `تم استيراد ${total} سجلًا`, stats: data as never };
}
