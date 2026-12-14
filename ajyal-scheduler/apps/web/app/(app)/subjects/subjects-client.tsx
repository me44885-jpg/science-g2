"use client";
import { ListChecks, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton, FormDialog, useRunAction, type Field, type Option } from "@/components/crud/form-dialog";
import { applySubjectToClasses, deleteSubject, saveSubject } from "./actions";

export const subjectFields = (roomTypes: Option[]): Field[] => [
  { type: "hidden", name: "id" }, { type: "hidden", name: "stage_id" },
  { type: "text", name: "code", label: "رمز المادة", required: true, dir: "ltr", placeholder: "SCI" },
  { type: "text", name: "name", label: "اسم المادة", required: true },
  { type: "text", name: "specialization", label: "التخصص" },
  { type: "color", name: "color", label: "لون المادة في الجداول" },
  { type: "number", name: "default_weekly_periods", label: "الحصص الأسبوعية (افتراضي)", min: 0, max: 20, required: true },
  { type: "number", name: "double_periods_per_week", label: "عدد الحصص المتصلة", min: 0, max: 10, required: true,
    hint: "كل متصلة = حصتان متجاورتان دون فسحة بينهما" },
  { type: "number", name: "max_per_day", label: "الحد الأعلى يوميًا للفصل", min: 1, max: 7, required: true },
  { type: "select", name: "required_room_type", label: "تتطلب غرفة خاصة", options: roomTypes, empty: "لا — في فصل الطلاب" },
  { type: "text", name: "display_tag", label: "وسم يُطبع في الخانة", placeholder: "وزاري/متقدمة/مستقبلية", span: 2 },
  { type: "switch", name: "allow_last_period", label: "يسمح بها في الحصة الأخيرة", hint: "نعم، يمكن وضعها في آخر حصة", span: 2 },
  { type: "textarea", name: "notes", label: "ملاحظات" },
];

export function SubjectRowActions({ subject, roomTypes, canEdit }: { subject: Record<string, unknown> & { id: string; name: string }; roomTypes: Option[]; canEdit: boolean }) {
  if (!canEdit) return null;
  return (
    <div className="flex justify-end">
      <FormDialog mode="edit" title={`تعديل ${subject.name}`} fields={subjectFields(roomTypes)} values={subject} action={saveSubject} />
      <DeleteButton action={() => deleteSubject(subject.id)} confirmText={`حذف مادة «${subject.name}» وإزالتها من خطط الفصول؟`} />
    </div>
  );
}

export function SubjectToolbar({ stageId, roomTypes }: { stageId: string; roomTypes: Option[] }) {
  const { pending, run } = useRunAction();
  return (
    <>
      <Button variant="outline" disabled={pending} onClick={() => { if (confirm("سيُضاف كل مادة غير موجودة في خطة أي فصل من فصول هذه المرحلة بعدد حصصها الافتراضي. الخطط الحالية لا تتغير. متابعة؟")) run(() => applySubjectToClasses(stageId)); }}
        title="يضيف المواد الناقصة لخطة كل فصل بعدد حصصها الافتراضي دون تغيير الموجود"><ListChecks /> تطبيق على خطط الفصول</Button>
      <FormDialog title="إضافة مادة" fields={subjectFields(roomTypes)} action={saveSubject}
        values={{ stage_id: stageId, color: "#2563eb", default_weekly_periods: 2, double_periods_per_week: 0, max_per_day: 1, allow_last_period: true }}
        trigger={<Button><Plus /> مادة جديدة</Button>} />
    </>
  );
}
