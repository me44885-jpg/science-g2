"use client";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton, FormDialog, type Field, type Option } from "@/components/crud/form-dialog";
import { WEEKDAYS } from "@/lib/utils";
import { DUTY_KINDS } from "@/lib/labels";
import { deleteDutyLocation, deleteDutyPeriod, deleteDutyRequirement, saveDutyLocation, saveDutyPeriod, saveDutyRequirement, saveDutySheet } from "./actions";

const days = WEEKDAYS.slice(0, 5).map((d, i) => ({ value: String(i), label: d }));
type V = Record<string, unknown> & { id?: string };

const periodFields: Field[] = [
  { type: "hidden", name: "id" }, { type: "hidden", name: "stage_id" },
  { type: "text", name: "name", label: "اسم الفترة", required: true, placeholder: "مناوبة الفسحة" },
  { type: "select", name: "kind", label: "النوع", options: DUTY_KINDS, required: true },
  { type: "time", name: "start_time", label: "من", required: true },
  { type: "time", name: "end_time", label: "إلى", required: true },
  { type: "number", name: "report_minutes_before", label: "الحضور قبل البداية (دقيقة)", min: 0, max: 60, required: true },
  { type: "number", name: "sort_order", label: "الترتيب", min: 0, max: 100, required: true },
];
export function DutyPeriodDialog({ values, edit }: { values: V; edit?: boolean }) {
  return <>
    <FormDialog mode={edit ? "edit" : "create"} title={edit ? "تعديل فترة مناوبة" : "إضافة فترة مناوبة"} fields={periodFields} values={values} action={saveDutyPeriod}
      trigger={edit ? undefined : <Button size="sm" variant="outline"><Plus /> فترة</Button>} />
    {edit && values.id ? <DeleteButton action={() => deleteDutyPeriod(values.id!)} confirmText="حذف الفترة واحتياجاتها؟" /> : null}
  </>;
}

const locFields: Field[] = [
  { type: "hidden", name: "id" }, { type: "hidden", name: "stage_id" },
  { type: "text", name: "group_name", label: "المجموعة / المنطقة", required: true, placeholder: "الساحة الداخلية" },
  { type: "text", name: "name", label: "الموقع", required: true, placeholder: "بوابة الساحة" },
  { type: "number", name: "sort_order", label: "الترتيب", min: 0, max: 200, required: true },
];
export function DutyLocationDialog({ values, edit }: { values: V; edit?: boolean }) {
  return <>
    <FormDialog mode={edit ? "edit" : "create"} title={edit ? "تعديل موقع" : "إضافة موقع مناوبة"} fields={locFields} values={values} action={saveDutyLocation}
      trigger={edit ? undefined : <Button size="sm" variant="outline"><Plus /> موقع</Button>} />
    {edit && values.id ? <DeleteButton action={() => deleteDutyLocation(values.id!)} confirmText="حذف الموقع واحتياجاته؟" /> : null}
  </>;
}

export function DutyRequirementDialog({ values, edit, locations, periods, teachers }: {
  values: V; edit?: boolean; locations: Option[]; periods: Option[]; teachers: Option[];
}) {
  const fields: Field[] = [
    { type: "hidden", name: "id" },
    { type: "select", name: "duty_location_id", label: "الموقع", options: locations, required: true },
    { type: "select", name: "duty_period_id", label: "الفترة", options: periods, required: true },
    { type: "checks", name: "weekdays", label: "الأيام", options: days, span: 2, columns: 5 },
    { type: "select", name: "frequency", label: "التكرار", options: [{ value: "daily", label: "يومية (مناوب مختلف كل يوم)" }, { value: "weekly", label: "أسبوعية (المناوب نفسه طوال الأسبوع)" }], required: true },
    { type: "number", name: "teachers_needed", label: "عدد المعلمين المطلوبين", min: 1, max: 10, required: true },
    { type: "number", name: "require_free_period_before", label: "متفرغ في الحصة رقم (قبلها)", min: 1, max: 12, hint: "اتركه فارغًا إن لم يُشترط" },
    { type: "number", name: "require_free_period_after", label: "متفرغ في الحصة رقم (بعدها)", min: 1, max: 12 },
    { type: "checks", name: "excluded_teacher_ids", label: "معلمون مستثنون من هذا الموقع", options: teachers, span: 2, columns: 3 },
    { type: "checks", name: "eligible_teacher_ids", label: "مقصور على معلمين محددين (اتركه فارغًا = الجميع)", options: teachers, span: 2, columns: 3 },
  ];
  return <>
    <FormDialog wide mode={edit ? "edit" : "create"} title={edit ? "تعديل احتياج مناوبة" : "إضافة احتياج مناوبة"} fields={fields} values={values} action={saveDutyRequirement}
      trigger={edit ? undefined : <Button size="sm"><Plus /> احتياج</Button>} />
    {edit && values.id ? <DeleteButton action={() => deleteDutyRequirement(values.id!)} confirmText="حذف هذا الاحتياج؟" /> : null}
  </>;
}

export function DutySheetDialog({ values }: { values: V }) {
  return <FormDialog wide mode="edit" title="ورقة المناوبات المطبوعة" values={values} action={saveDutySheet}
    trigger={<Button size="sm" variant="outline"><Pencil /> تعديل الورقة</Button>}
    fields={[
      { type: "hidden", name: "id" }, { type: "hidden", name: "stage_id" }, { type: "hidden", name: "academic_term_id" },
      { type: "text", name: "title", label: "العنوان", required: true, span: 2 },
      { type: "textarea", name: "supervisors", label: "المشرفون", rows: 2 },
      { type: "textarea", name: "instructions", label: "التعليمات (سطر لكل تعليمة)", rows: 8 },
    ]} />;
}
