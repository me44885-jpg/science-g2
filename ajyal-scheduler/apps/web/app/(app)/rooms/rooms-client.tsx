"use client";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton, FormDialog, type Field, type Option } from "@/components/crud/form-dialog";
import { deleteRoom, saveRoom } from "./actions";

const fields = (types: Option[], stages: Option[]): Field[] => [
  { type: "hidden", name: "id" },
  { type: "text", name: "name", label: "اسم الغرفة", required: true, placeholder: "مختبر العلوم والتكنولوجيا 1" },
  { type: "select", name: "room_type", label: "النوع", options: types, required: true },
  { type: "number", name: "capacity", label: "السعة (اختياري)", min: 0, max: 500 },
  { type: "switch", name: "is_active", label: "متاحة للجدولة" },
  { type: "checks", name: "stage_ids", label: "المراحل التي تستخدمها", options: stages, hint: "اتركها فارغة إن كانت لجميع المراحل (مثل المسبح المشترك)" },
];

export function RoomActions({ room, types, stages, canEdit }: { room: Record<string, unknown> & { id: string; name: string }; types: Option[]; stages: Option[]; canEdit: boolean }) {
  if (!canEdit) return null;
  return (
    <div className="flex justify-end">
      <FormDialog mode="edit" title={`تعديل ${room.name}`} fields={fields(types, stages)} values={room} action={saveRoom} />
      <DeleteButton action={() => deleteRoom(room.id)} confirmText={`حذف «${room.name}»؟`} />
    </div>
  );
}

export function NewRoom({ types, stages }: { types: Option[]; stages: Option[] }) {
  return <FormDialog title="إضافة غرفة" fields={fields(types, stages)} action={saveRoom}
    values={{ room_type: "lab_science_tech", is_active: true, stage_ids: [] }} trigger={<Button><Plus /> غرفة جديدة</Button>} />;
}
