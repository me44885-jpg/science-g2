"use client";
import { Plus, Rows3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton, FormDialog, type Field, type Option } from "@/components/crud/form-dialog";
import { bulkCreateClassrooms, deleteClassroom, saveClassroom } from "./actions";

const fields = (teachers: Option[]): Field[] => [
  { type: "hidden", name: "id" }, { type: "hidden", name: "stage_id" },
  { type: "number", name: "grade", label: "الصف (رقم)", min: 1, max: 12, required: true },
  { type: "text", name: "section", label: "الشعبة", required: true, placeholder: "أ" },
  { type: "text", name: "name", label: "اسم الفصل", required: true, placeholder: "رابع/أ" },
  { type: "text", name: "code", label: "رمز الفصل", required: true, dir: "ltr", placeholder: "4A" },
  { type: "number", name: "student_count", label: "عدد الطلاب (اختياري)", min: 0, max: 80 },
  { type: "number", name: "sort_order", label: "الترتيب", min: 0, max: 500, required: true },
  { type: "select", name: "homeroom_teacher_id", label: "معلم الفصل", options: teachers, empty: "— لا يوجد —", span: 2,
    hint: "في الصفوف الأولية: المعلم الذي يدرّس معظم مواد الفصل" },
  { type: "textarea", name: "print_notes", label: "ملاحظات تُطبع أسفل جدول الفصل", rows: 3 },
];

export function ClassroomActions({ c, teachers, canEdit }: { c: Record<string, unknown> & { id: string; name: string }; teachers: Option[]; canEdit: boolean }) {
  if (!canEdit) return null;
  return (
    <div className="flex justify-end">
      <FormDialog mode="edit" title={`تعديل ${c.name}`} fields={fields(teachers)} values={c} action={saveClassroom} />
      <DeleteButton action={() => deleteClassroom(c.id)} confirmText={`حذف الفصل «${c.name}» وخطته وجدوله؟`} />
    </div>
  );
}

export function ClassroomToolbar({ stageId, teachers, nextOrder }: { stageId: string; teachers: Option[]; nextOrder: number }) {
  return (
    <>
      <FormDialog title="إنشاء شعب صف" description="مثال: الصف 4 باسم «رابع» والشعب «أ ب ج د هـ و»"
        fields={[
          { type: "hidden", name: "stage_id" },
          { type: "number", name: "grade", label: "الصف (رقم)", min: 1, max: 12, required: true },
          { type: "text", name: "grade_name", label: "اسم الصف", required: true, placeholder: "رابع" },
          { type: "text", name: "sections", label: "الشعب (مفصولة بمسافة)", required: true, placeholder: "أ ب ج د", span: 2 },
        ]}
        values={{ stage_id: stageId }} action={bulkCreateClassrooms}
        trigger={<Button variant="outline"><Rows3 /> إنشاء شعب صف</Button>} />
      <FormDialog title="إضافة فصل" fields={fields(teachers)} action={saveClassroom}
        values={{ stage_id: stageId, sort_order: nextOrder }} trigger={<Button><Plus /> فصل جديد</Button>} />
    </>
  );
}
