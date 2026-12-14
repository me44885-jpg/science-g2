import "server-only";
import { cache } from "react";
import { logoUrl } from "@/lib/logo";
import { createClient } from "@/lib/supabase/server";

/** فترة في اليوم الدراسي (حصة أو فسحة أو صلاة…) بأوقاتها — من التوقيت الافتراضي للمرحلة */
export type Period = { seq: number; kind: string; period_no: number | null; label: string | null; start: string; end: string };
export type TStage = { id: string; name: string; code: string; color: string | null; days: number[]; periods: Period[]; lastPeriod: number };
export type TClass = { id: string; name: string; stage_id: string; grade: number; homeroom_teacher_id: string | null; print_notes: string | null };
export type TTeacher = { id: string; name: string; short: string; stage_ids: string[]; workdays: number[]; can_duty: boolean; subject_ids: string[] };
export type TSubject = { id: string; name: string; code: string | null; color: string | null; tag: string | null; stage_id: string };
export type TRoom = { id: string; name: string; room_type: string };
export type TEntry = {
  id: string; classroom_id: string; subject_id: string; teacher_id: string | null; room_id: string | null;
  weekday: number; period_no: number; block_id: string | null; is_override: boolean; override_reason: string | null;
};
export type TDutyReq = { id: string; location: string; group: string; location_order: number; period_id: string; period_name: string;
  period_kind: string; start: string; end: string; stage_id: string; weekdays: number[]; needed: number; period_order: number; free_before: number | null; free_after: number | null };
export type TDuty = { id: string; duty_requirement_id: string; teacher_id: string; weekday: number; is_override: boolean };
export type TDutySheet = { stage_id: string; title: string; supervisors: string; instructions: string[] };
export type Branding = {
  school_name: string; logo: string; header_logos: string[]; stage_line?: string; ministry_line?: string;
  footer_slogan?: string; principal_name?: string; principal_title?: string; year_name?: string;
};
export type TVersion = { id: string; name: string; status: string; kind: string; created_at: string; updated_at: string; fairness_score: number | null; parent_version_id: string | null };

export type TimetableData = {
  version: TVersion; stages: TStage[]; classes: TClass[]; teachers: TTeacher[]; subjects: TSubject[]; rooms: TRoom[];
  entries: TEntry[]; dutyReqs: TDutyReq[]; duties: TDuty[]; dutySheets: TDutySheet[]; branding: Branding;
};

async function all<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

/** أسماء مختصرة للخانات الصغيرة: «محمد سمور» من «محمد بن أحمد سمور» */
export function shortName(full: string, short?: string | null): string {
  if (short) return short;
  const parts = full.split(/\s+/).filter((p) => !["بن", "بنت", "أ/", "أ."].includes(p));
  return parts.length <= 2 ? parts.join(" ") : `${parts[0]} ${parts[parts.length - 1]}`;
}

/** كل ما يلزم لعرض إصدار وطباعته وتعديله (RLS: المشاهد يرى المعتمد فقط) */
export const loadTimetable = cache(async (versionId: string): Promise<TimetableData | null> => {
  const sb = await createClient();
  const { data: version } = await sb.from("schedule_versions")
    .select("id, name, status, kind, created_at, updated_at, fairness_score, parent_version_id, academic_year_id, school_id").eq("id", versionId).maybeSingle();
  if (!version) return null;

  const [stagesR, daysR, profilesR, classesR, teachersR, tsaR, tsubR, subjectsR, roomsR, schoolR, yearR, sheetsR, locsR, dperR, dreqR] = await Promise.all([
    sb.from("stages").select("id, name, code, color, sort_order").eq("academic_year_id", version.academic_year_id).eq("is_active", true).order("sort_order"),
    sb.from("stage_days").select("stage_id, weekday, is_active"),
    sb.from("timing_profiles").select("id, stage_id, is_default, is_active").eq("is_default", true),
    sb.from("classrooms").select("id, name, stage_id, grade, sort_order, homeroom_teacher_id, print_notes").order("grade").order("sort_order"),
    sb.from("teachers").select("id, full_name, short_name, workdays, can_do_duty, is_active").order("full_name"),
    sb.from("teacher_stage_assignments").select("teacher_id, stage_id"),
    sb.from("teacher_subjects").select("teacher_id, subject_id"),
    sb.from("subjects").select("id, name, code, color, display_tag, stage_id"),
    sb.from("rooms").select("id, name, room_type").eq("is_active", true).order("name"),
    sb.from("schools").select("name, logo_path, branding").eq("id", version.school_id).single(),
    sb.from("academic_years").select("name").eq("id", version.academic_year_id).single(),
    sb.from("duty_sheets").select("stage_id, title, supervisors, instructions"),
    sb.from("duty_locations").select("id, name, group_name, sort_order, stage_id, is_active"),
    sb.from("duty_periods").select("id, name, kind, start_time, end_time, sort_order, stage_id"),
    sb.from("duty_requirements").select("id, duty_location_id, duty_period_id, weekdays, teachers_needed, require_free_period_before, require_free_period_after"),
  ]);
  const profiles = profilesR.data ?? [];
  const periodRows = profiles.length
    ? (await sb.from("periods").select("timing_profile_id, weekday, seq, kind, period_no, label, start_time, end_time")
        .in("timing_profile_id", profiles.map((p) => p.id)).order("seq")).data ?? []
    : [];

  const stages: TStage[] = (stagesR.data ?? []).map((s) => {
    const prof = profiles.find((p) => p.stage_id === s.id);
    // الفترات العامة (بلا يوم محدد) هي رأس الجدول
    const ps = periodRows.filter((p) => p.timing_profile_id === prof?.id && p.weekday == null)
      .map((p) => ({ seq: p.seq, kind: p.kind, period_no: p.period_no, label: p.label, start: p.start_time.slice(0, 5), end: p.end_time.slice(0, 5) }));
    const lessons = ps.filter((p) => p.kind === "lesson");
    return {
      id: s.id, name: s.name, code: s.code, color: s.color,
      days: (daysR.data ?? []).filter((d) => d.stage_id === s.id && d.is_active).map((d) => d.weekday).sort(),
      periods: ps, lastPeriod: Math.max(0, ...lessons.map((p) => p.period_no ?? 0)),
    };
  });
  const stageIds = new Set(stages.map((s) => s.id));

  const tsa = tsaR.data ?? [], tsub = tsubR.data ?? [];
  const teachers: TTeacher[] = (teachersR.data ?? []).filter((t) => t.is_active).map((t) => ({
    id: t.id, name: t.full_name, short: shortName(t.full_name, t.short_name),
    stage_ids: tsa.filter((a) => a.teacher_id === t.id && stageIds.has(a.stage_id)).map((a) => a.stage_id),
    workdays: t.workdays ?? [], can_duty: t.can_do_duty,
    subject_ids: tsub.filter((a) => a.teacher_id === t.id).map((a) => a.subject_id),
  }));

  const [entries, duties] = await Promise.all([
    all<TEntry>((a, b) => sb.from("schedule_entries")
      .select("id, classroom_id, subject_id, teacher_id, room_id, weekday, period_no, block_id, is_override, override_reason")
      .eq("version_id", versionId).order("id").range(a, b)),
    all<TDuty>((a, b) => sb.from("duty_assignments").select("id, duty_requirement_id, teacher_id, weekday, is_override")
      .eq("version_id", versionId).order("id").range(a, b)),
  ]);

  const locs = new Map((locsR.data ?? []).map((l) => [l.id, l]));
  const dpers = new Map((dperR.data ?? []).map((p) => [p.id, p]));
  const dutyReqs: TDutyReq[] = (dreqR.data ?? []).flatMap((r) => {
    const l = locs.get(r.duty_location_id), p = dpers.get(r.duty_period_id);
    if (!l || !p || !stageIds.has(p.stage_id) || !l.is_active) return [];
    return [{ id: r.id, location: l.name, group: l.group_name ?? "", location_order: l.sort_order ?? 0, period_id: p.id,
      period_name: p.name, period_kind: p.kind, start: p.start_time.slice(0, 5), end: p.end_time.slice(0, 5),
      stage_id: p.stage_id, weekdays: r.weekdays, needed: r.teachers_needed, period_order: p.sort_order ?? 0,
      free_before: r.require_free_period_before, free_after: r.require_free_period_after }];
  }).sort((a, b) => a.period_order - b.period_order || a.start.localeCompare(b.start) || a.group.localeCompare(b.group, "ar") || a.location_order - b.location_order);

  const school = schoolR.data;
  const br = (school?.branding ?? {}) as Partial<Branding> & { header_logos?: string[] };
  const branding: Branding = {
    ...br,
    school_name: school?.name ?? "مدارس أجيال المواهب",
    logo: logoUrl(school?.logo_path),
    header_logos: (br.header_logos ?? []).map(logoUrl),
    year_name: yearR.data?.name,
  };

  return {
    version: version as TVersion, stages,
    classes: (classesR.data ?? []).filter((c) => stageIds.has(c.stage_id)) as TClass[],
    teachers, subjects: (subjectsR.data ?? []).map((s) => ({ id: s.id, name: s.name, code: s.code, color: s.color, tag: s.display_tag, stage_id: s.stage_id })),
    rooms: roomsR.data ?? [], entries, dutyReqs, duties,
    dutySheets: (sheetsR.data ?? []).map((s) => ({ stage_id: s.stage_id, title: s.title, supervisors: s.supervisors ?? "", instructions: s.instructions ?? [] })),
    branding,
  };
});

/** الإصدار الافتراضي للعرض: المعتمد الأحدث، وإلا أحدث مسودة (للمدير ومسؤول الجدولة) */
export async function defaultVersionId(): Promise<string | null> {
  const sb = await createClient();
  const { data } = await sb.from("schedule_versions").select("id, status, updated_at").neq("status", "archived")
    .order("updated_at", { ascending: false }).limit(20);
  const v = (data ?? []).find((x) => x.status === "approved") ?? (data ?? [])[0];
  return v?.id ?? null;
}
