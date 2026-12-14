import "server-only";
import { cache } from "react";
import { getCurrentYear } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const STAGE_CODES = [
  { value: "primary_lower", label: "الصفوف الأولية (المرحلة الأولية)" },
  { value: "primary_upper", label: "الصفوف العليا (المرحلة العليا)" },
  { value: "middle", label: "المرحلة المتوسطة" },
  { value: "secondary", label: "المرحلة الثانوية" },
];

export const getStages = cache(async () => {
  const year = await getCurrentYear();
  if (!year) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("stages")
    .select("id, code, name, color, sort_order, transition_minutes, is_active")
    .eq("academic_year_id", year.id).order("sort_order");
  return data ?? [];
});

export const getSubjects = cache(async () => {
  const stages = await getStages();
  if (!stages.length) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("subjects").select("*")
    .in("stage_id", stages.map((s) => s.id)).order("name");
  return data ?? [];
});

export const getTeachers = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("teachers")
    .select("*, teacher_stage_assignments(stage_id), teacher_subjects(subject_id)")
    .order("full_name");
  return data ?? [];
});

export const getClassrooms = cache(async () => {
  const stages = await getStages();
  if (!stages.length) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("classrooms").select("*")
    .in("stage_id", stages.map((s) => s.id)).order("grade").order("sort_order");
  return data ?? [];
});

export const getRooms = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("rooms").select("*").order("name");
  return data ?? [];
});

export const ROOM_TYPES = [
  { value: "lab_science_tech", label: "مختبر علوم وتكنولوجيا" },
  { value: "lab_computer", label: "معمل حاسب" },
  { value: "pool", label: "مسبح" },
  { value: "gym", label: "صالة رياضية" },
  { value: "art", label: "مرسم / غرفة فنون" },
  { value: "hall", label: "قاعة" },
  { value: "classroom", label: "فصل دراسي" },
];
export const roomTypeLabel = (v: string | null) => ROOM_TYPES.find((r) => r.value === v)?.label ?? v ?? "";
