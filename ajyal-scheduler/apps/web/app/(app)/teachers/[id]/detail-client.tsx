"use client";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton, FormDialog } from "@/components/crud/form-dialog";
import { WEEKDAYS } from "@/lib/utils";
import { PREF_KINDS } from "@/lib/labels";
import { addAvailability, addPreference, deleteAvailability, deletePreference } from "../actions";

const days = WEEKDAYS.slice(0, 5).map((d, i) => ({ value: String(i), label: d }));

export function AddAvailability({ teacherId }: { teacherId: string }) {
  return <FormDialog title="إضافة فترة عدم توفر" description="لن يُجدول المعلم في أي حصة أو مناوبة تتداخل مع هذه الفترة"
    fields={[
      { type: "hidden", name: "teacher_id" },
      { type: "select", name: "weekday", label: "اليوم", options: days, required: true, span: 2 },
      { type: "time", name: "start_time", label: "من", required: true },
      { type: "time", name: "end_time", label: "إلى", required: true },
      { type: "switch", name: "is_hard", label: "إلزامي (إن لم يُفعَّل يُعامل كتفضيل)" },
      { type: "text", name: "reason", label: "السبب (اختياري)" },
    ]}
    values={{ teacher_id: teacherId, weekday: "0", start_time: "07:15", end_time: "09:00", is_hard: true }}
    action={addAvailability} trigger={<Button size="sm" variant="outline"><Plus /> فترة</Button>} />;
}
export function DelAvailability({ id }: { id: string }) {
  return <DeleteButton action={() => deleteAvailability(id)} confirmText="حذف هذه الفترة؟" />;
}

export function AddPreference({ teacherId }: { teacherId: string }) {
  return <FormDialog title="إضافة تفضيل" description="التفضيلات قيود مرنة: يحاول المحرك تحقيقها حسب وزنها دون أن تمنع إنشاء الجدول"
    fields={[
      { type: "hidden", name: "teacher_id" },
      { type: "select", name: "kind", label: "نوع التفضيل", options: PREF_KINDS, required: true, span: 2 },
      { type: "select", name: "weekday", label: "اليوم (لتجنّب يوم)", options: days, empty: "—" },
      { type: "number", name: "period_no", label: "رقم الحصة (لتجنّب حصة)", min: 1, max: 12 },
      { type: "number", name: "weight", label: "الأهمية (0–100)", min: 0, max: 100, required: true, span: 2 },
    ]}
    values={{ teacher_id: teacherId, kind: "avoid_day", weight: 10 }}
    action={addPreference} trigger={<Button size="sm" variant="outline"><Plus /> تفضيل</Button>} />;
}
export function DelPreference({ id }: { id: string }) {
  return <DeleteButton action={() => deletePreference(id)} confirmText="حذف هذا التفضيل؟" />;
}
