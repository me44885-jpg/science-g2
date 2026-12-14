"use client";
import { Star, Plus, Copy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DeleteButton, FormDialog, useRunAction, type Field } from "@/components/crud/form-dialog";
import { WEEKDAYS } from "@/lib/utils";
import { deleteProfile, deleteStage, saveProfile, saveStage, setDefaultProfile } from "./actions";

const DAY_OPTS = WEEKDAYS.map((d, i) => ({ value: String(i), label: d }));

export function stageFields(codes: { value: string; label: string }[]): Field[] {
  return [
    { type: "hidden", name: "id" },
    { type: "select", name: "code", label: "نوع المرحلة", options: codes, required: true },
    { type: "text", name: "name", label: "اسم المرحلة", required: true, placeholder: "الصفوف العليا" },
    { type: "color", name: "color", label: "اللون" },
    { type: "number", name: "sort_order", label: "الترتيب", min: 1, max: 20, required: true },
    { type: "number", name: "transition_minutes", label: "دقائق الانتقال للمعلم المشترك", min: 0, max: 60,
      hint: "إن كان المبنى منفصلًا ويحتاج المعلم وقتًا للانتقال بين المرحلتين", span: 2 },
    { type: "checks", name: "weekdays", label: "أيام الدراسة", options: DAY_OPTS, columns: 3 },
  ];
}

export function StageActions({ stage, weekdays, codes, canEdit }: {
  stage: { id: string; code: string; name: string; color: string; sort_order: number; transition_minutes: number };
  weekdays: number[]; codes: { value: string; label: string }[]; canEdit: boolean;
}) {
  if (!canEdit) return null;
  return (
    <div className="flex">
      <FormDialog mode="edit" title={`تعديل ${stage.name}`} fields={stageFields(codes)} action={saveStage}
        values={{ ...stage, weekdays: weekdays.map(String) }} />
      <DeleteButton action={() => deleteStage(stage.id)}
        confirmText={`حذف «${stage.name}» سيحذف فصولها وموادها وأوقاتها نهائيًا. هل أنت متأكد؟`} />
    </div>
  );
}

export function NewStageButton({ codes, nextOrder }: { codes: { value: string; label: string }[]; nextOrder: number }) {
  return (
    <FormDialog title="إضافة مرحلة" fields={stageFields(codes)} action={saveStage}
      values={{ color: "#0e7c86", sort_order: nextOrder, transition_minutes: 0, weekdays: ["0", "1", "2", "3", "4"] }}
      trigger={<Button><Plus /> مرحلة جديدة</Button>} />
  );
}

const profileFields = (others: { value: string; label: string }[], isNew: boolean): Field[] => [
  { type: "hidden", name: "id" },
  { type: "hidden", name: "stage_id" },
  { type: "text", name: "name", label: "اسم التوقيت", required: true, placeholder: "التوقيت الصيفي / رمضان" },
  ...(isNew ? [{ type: "select", name: "copy_from", label: "نسخ الفترات من", options: others, empty: "— بدون نسخ —" } as Field] : []),
  { type: "text", name: "valid_from", label: "يسري من (اختياري)", placeholder: "2027-01-15", dir: "ltr" },
  { type: "text", name: "valid_to", label: "حتى (اختياري)", placeholder: "2027-06-10", dir: "ltr" },
  { type: "switch", name: "is_active", label: "يدخل في فحص التعارض", hint: "يُفحص المعلم المشترك على هذا التوقيت أيضًا عند الجدولة", span: 2 },
];

export function ProfileToolbar({ stageId, profile, others, canEdit }: {
  stageId: string;
  profile: { id: string; name: string; is_default: boolean; is_active: boolean; valid_from: string | null; valid_to: string | null };
  others: { value: string; label: string }[]; canEdit: boolean;
}) {
  const { pending, run } = useRunAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {profile.is_default ? <Badge variant="success"><Star className="size-3" /> افتراضي</Badge> : null}
      {profile.is_active ? <Badge variant="navy">يُفحص عند الجدولة</Badge> : <Badge variant="muted">غير مفعّل</Badge>}
      {canEdit ? (
        <>
          {!profile.is_default ? (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setDefaultProfile(stageId, profile.id))}>
              <Star /> اجعله افتراضيًا
            </Button>
          ) : null}
          <FormDialog mode="edit" title={`تعديل ${profile.name}`} fields={profileFields(others, false)} action={saveProfile}
            values={{ ...profile, stage_id: stageId }} />
          {!profile.is_default ? (
            <DeleteButton action={() => deleteProfile(profile.id)} confirmText={`حذف «${profile.name}» وجميع فتراته؟`} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function NewProfileButton({ stageId, others }: { stageId: string; others: { value: string; label: string }[] }) {
  return (
    <FormDialog title="ملف توقيت جديد" description="مثل التوقيت الصيفي أو توقيت رمضان؛ الجدول نفسه يبقى صالحًا لأن الحصص مرتبطة برقمها"
      fields={profileFields(others, true)} action={saveProfile}
      values={{ stage_id: stageId, is_active: false, copy_from: others[0]?.value }}
      trigger={<Button size="sm" variant="outline"><Copy /> توقيت جديد</Button>} />
  );
}
