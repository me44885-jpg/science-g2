import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ROOM_TYPES } from "@/lib/data";
import { FALSE_WORDS, SHEETS, TRUE_WORDS, normHeader, type Preview, type PreviewRow, type RawSheets, type SheetKey } from "./spec";

type Payload = { subjects: object[]; teachers: object[]; classrooms: object[]; requirements: object[] };

/**
 * التحقق من صفوف Excel مقابل قاعدة البيانات وبقية الملف.
 * ينتج معاينة لكل صف (جديد/تحديث/خطأ) وحمولة جاهزة لدالة import_data تضم الصفوف السليمة فقط.
 */
export async function validateSheets(raw: RawSheets, missingHeaders: Preview["missingHeaders"] = {}) {
  const sb = await createClient();
  const { data: year } = await sb.from("academic_years").select("id").eq("is_current", true).maybeSingle();
  const [{ data: stages }, { data: subjects }, { data: teachers }, { data: classrooms }, { data: tsub }, { data: tstage }, { data: reqs }] = await Promise.all([
    sb.from("stages").select("id, code, name").eq("academic_year_id", year?.id ?? ""),
    sb.from("subjects").select("id, stage_id, code, name, default_weekly_periods, double_periods_per_week"),
    sb.from("teachers").select("id, employee_code, full_name, weekly_load_target, weekly_load_max"),
    sb.from("classrooms").select("id, stage_id, code, name"),
    sb.from("teacher_subjects").select("teacher_id, subject_id"),
    sb.from("teacher_stage_assignments").select("teacher_id, stage_id"),
    sb.from("class_subject_requirements").select("classroom_id, subject_id"),
  ]);
  const S = stages ?? [];
  const stageOf = (v: string) => S.find((s) => normHeader(s.name) === normHeader(v) || s.code === v.trim());
  const roomType = (v: string) => ROOM_TYPES.find((r) => r.value === v || normHeader(r.label) === normHeader(v))?.value;

  const preview: Preview = { sheets: {}, missingHeaders, ok: true };
  const payload: Payload = { subjects: [], teachers: [], classrooms: [], requirements: [] };

  const run = (key: SheetKey, fn: (r: PreviewRow, v: Record<string, string>, err: (m: string, col?: string) => void, warn: (m: string) => void, checkNew: () => void) => void) => {
    const spec = SHEETS.find((s) => s.key === key)!;
    preview.sheets[key] = (raw[key] ?? []).map((rr) => {
      const r: PreviewRow = { ...rr, values: { ...rr.values }, status: "new", errors: [], warnings: [], cellErrors: [] };
      const err = (m: string, col?: string) => { r.errors.push(m); if (col) r.cellErrors.push(col); };
      const warn = (m: string) => r.warnings.push(m);
      const v = r.values;
      for (const c of spec.cols) {
        v[c.key] = (v[c.key] ?? "").trim();
        if (c.required && !v[c.key]) err(`«${c.header}» مطلوب`, c.key);
        if (v[c.key] && c.kind === "int" && !/^\d+$/.test(v[c.key])) err(`«${c.header}» يجب أن يكون رقمًا صحيحًا`, c.key);
        if (v[c.key] && c.kind === "bool" && ![...TRUE_WORDS, ...FALSE_WORDS].includes(v[c.key].toLowerCase())) err(`«${c.header}»: اكتب نعم أو لا`, c.key);
        if (v[c.key] && c.kind === "color" && !/^#?[0-9a-fA-F]{6}$/.test(v[c.key])) err(`«${c.header}» لون غير صالح (مثل #2563EB)`, c.key);
      }
      // الأعمدة الإلزامية عند الإضافة فقط (تُستدعى داخل كل ورقة بعد تحديد جديد/تحديث)
      const checkNew = () => { if (r.status === "new") for (const c of spec.cols) if (c.newOnly && !v[c.key]) err(`«${c.header}» مطلوب عند إضافة سجل جديد`, c.key); };
      fn(r, v, err, warn, checkNew); // تعرض كل أخطاء الصف دفعة واحدة؛ الحفظ يُمنع بأي خطأ
      if (r.errors.length) { r.status = "error"; preview.ok = false; }
      return r;
    });
  };
  const int = (v: string) => (v === "" ? null : Number(v));
  const bool = (v: string) => (v === "" ? null : TRUE_WORDS.includes(v.toLowerCase()));
  const nul = (v: string) => (v === "" ? null : v);
  const range = (v: string, lo: number, hi: number, label: string, col: string, err: (m: string, c?: string) => void) => {
    if (v !== "" && (Number(v) < lo || Number(v) > hi)) err(`«${label}» يجب أن يكون بين ${lo} و${hi}`, col);
  };

  // ---------- المواد ----------
  const fileSubjects = new Set<string>();             // stage_id|code
  run("subjects", (r, v, err, warn, checkNew) => {
    const st = stageOf(v.stage);
    if (!st) return err(`المرحلة «${v.stage}» غير موجودة`, "stage");
    const k = `${st.id}|${v.code}`;
    if (fileSubjects.has(k)) return err(`الرمز ${v.code} مكرر في الملف لنفس المرحلة`, "code");
    const ex = subjects?.find((s) => s.stage_id === st.id && s.code === v.code);
    r.status = ex ? "update" : "new";
    range(v.default_weekly_periods, 0, 20, "الحصص الأسبوعية", "default_weekly_periods", err);
    range(v.double_periods_per_week, 0, 10, "الحصص المتصلة", "double_periods_per_week", err);
    range(v.max_per_day, 1, 7, "الحد اليومي", "max_per_day", err);
    const weekly = int(v.default_weekly_periods) ?? ex?.default_weekly_periods ?? 1;
    const dbl = int(v.double_periods_per_week) ?? ex?.double_periods_per_week ?? 0;
    if (dbl * 2 > weekly) err("الحصص المتصلة × 2 أكثر من الحصص الأسبوعية", "double_periods_per_week");
    let room: string | null = null;
    if (v.required_room_type) { room = roomType(v.required_room_type) ?? null; if (!room) err(`نوع الغرفة «${v.required_room_type}» غير معروف`, "required_room_type"); }
    const dupName = v.name ? subjects?.find((s) => s.stage_id === st.id && s.name === v.name && s.code !== v.code) : undefined;
    if (dupName) warn(`توجد مادة بالاسم نفسه برمز مختلف (${dupName.code})`);
    checkNew();
    if (r.errors.length) return;
    fileSubjects.add(k);
    payload.subjects.push({ stage_id: st.id, code: v.code, name: nul(v.name), specialization: nul(v.specialization),
      default_weekly_periods: int(v.default_weekly_periods), double_periods_per_week: int(v.double_periods_per_week),
      max_per_day: int(v.max_per_day), allow_last_period: bool(v.allow_last_period), required_room_type: room,
      display_tag: nul(v.display_tag), color: v.color ? (v.color.startsWith("#") ? v.color : `#${v.color}`) : null });
  });
  const subjectExists = (stageId: string, code: string) =>
    fileSubjects.has(`${stageId}|${code}`) || !!subjects?.some((s) => s.stage_id === stageId && s.code === code);

  // ---------- المعلمون ----------
  const fileTeachers = new Map<string, { stages: Set<string>; subjects: Set<string> }>(); // code → stages, stage|subject
  run("teachers", (r, v, err, warn, checkNew) => {
    if (fileTeachers.has(v.employee_code)) return err(`الرقم التعريفي ${v.employee_code} مكرر في الملف`, "employee_code");
    const ex = teachers?.find((t) => t.employee_code === v.employee_code);
    r.status = ex ? "update" : "new";
    const sameName = v.full_name && teachers?.find((t) => t.full_name.trim() === v.full_name && t.employee_code !== v.employee_code);
    if (sameName) warn(`يوجد معلم بالاسم نفسه برقم مختلف (${sameName.employee_code}). المعلم المشترك يُسجَّل مرة واحدة فقط`);
    const stageIds = new Set<string>(ex ? (tstage ?? []).filter((a) => a.teacher_id === ex.id).map((a) => a.stage_id) : []);
    const stageList = v.stages.split(/[,،;]/).map((x) => x.trim()).filter(Boolean);
    for (const s of stageList) { const st = stageOf(s); if (!st) err(`المرحلة «${s}» غير موجودة`, "stages"); else stageIds.add(st.id); }
    if (!ex && !stageIds.size) err("حدّد مرحلة واحدة على الأقل للمعلم الجديد", "stages");
    const subj: { stage_id: string; code: string }[] = [];
    for (const code of v.subjects.split(/[,،;\s]+/).map((x) => x.trim()).filter(Boolean)) {
      const hits = [...stageIds].filter((sid) => subjectExists(sid, code));
      if (!hits.length) err(`رمز المادة ${code} غير موجود في مراحل المعلم`, "subjects");
      hits.forEach((sid) => subj.push({ stage_id: sid, code }));
    }
    ["weekly_load_target", "weekly_load_max"].forEach((k) => range(v[k], 0, 60, k === "weekly_load_target" ? "النصاب المستهدف" : "الحد الأعلى للنصاب", k, err));
    range(v.daily_max, 0, 12, "الحد اليومي الأعلى", "daily_max", err);
    range(v.daily_min, 0, 12, "الحد اليومي الأدنى", "daily_min", err);
    range(v.max_duties_per_week, 0, 20, "الحد الأعلى للمناوبات", "max_duties_per_week", err);
    const target = int(v.weekly_load_target) ?? ex?.weekly_load_target ?? 24;
    const max = int(v.weekly_load_max) ?? (ex ? ex.weekly_load_max : target);
    if (target > max) err("النصاب المستهدف أكبر من الحد الأعلى", "weekly_load_max");
    if (v.daily_min && v.daily_max && Number(v.daily_min) > Number(v.daily_max)) err("الحد اليومي الأدنى أكبر من الأعلى", "daily_min");
    if (stageList.length > 1) warn("معلم مشترك بين أكثر من مرحلة — سيُعامل كمعلم واحد");
    checkNew();
    if (r.errors.length) return;
    fileTeachers.set(v.employee_code, { stages: stageIds, subjects: new Set(subj.map((s) => `${s.stage_id}|${s.code}`)) });
    payload.teachers.push({ employee_code: v.employee_code, full_name: nul(v.full_name), short_name: nul(v.short_name),
      specialization: nul(v.specialization), weekly_load_target: int(v.weekly_load_target), weekly_load_max: int(v.weekly_load_max),
      daily_max: int(v.daily_max), daily_min: int(v.daily_min), can_do_duty: bool(v.can_do_duty),
      max_duties_per_week: int(v.max_duties_per_week), notes: nul(v.notes),
      stage_ids: [...stageIds].filter((s) => stageList.some((x) => stageOf(x)?.id === s)), subjects: subj });
  });
  const teacherInfo = (code: string) => {
    const f = fileTeachers.get(code);
    const ex = teachers?.find((t) => t.employee_code === code);
    if (!f && !ex) return null;
    const stagesSet = new Set(f?.stages ?? []);
    const subjSet = new Set(f?.subjects ?? []);
    if (ex) {
      (tstage ?? []).filter((a) => a.teacher_id === ex.id).forEach((a) => stagesSet.add(a.stage_id));
      (tsub ?? []).filter((a) => a.teacher_id === ex.id).forEach((a) => {
        const s = subjects?.find((x) => x.id === a.subject_id); if (s) subjSet.add(`${s.stage_id}|${s.code}`);
      });
    }
    return { stages: stagesSet, subjects: subjSet };
  };

  // ---------- الفصول ----------
  const fileClasses = new Set<string>();
  const fileClassNames = new Set<string>();
  run("classrooms", (r, v, err, _w, checkNew) => {
    const st = stageOf(v.stage);
    if (!st) return err(`المرحلة «${v.stage}» غير موجودة`, "stage");
    const k = `${st.id}|${v.code}`;
    if (fileClasses.has(k)) return err(`رمز الفصل ${v.code} مكرر في الملف`, "code");
    if (v.name && fileClassNames.has(`${st.id}|${v.name}`)) return err(`اسم الفصل ${v.name} مكرر في الملف`, "name");
    const ex = classrooms?.find((c) => c.stage_id === st.id && c.code === v.code);
    r.status = ex ? "update" : "new";
    const nameClash = v.name ? classrooms?.find((c) => c.stage_id === st.id && c.name === v.name && c.code !== v.code) : undefined;
    if (nameClash) err(`يوجد فصل آخر بالاسم «${v.name}» (رمزه ${nameClash.code})`, "name");
    range(v.grade, 1, 12, "الصف", "grade", err);
    range(v.student_count, 0, 80, "عدد الطلاب", "student_count", err);
    if (v.homeroom_code) {
      const t = teacherInfo(v.homeroom_code);
      if (!t) err(`معلم الفصل ${v.homeroom_code} غير موجود`, "homeroom_code");
    }
    checkNew();
    if (r.errors.length) return;
    fileClasses.add(k); fileClassNames.add(`${st.id}|${v.name}`);
    payload.classrooms.push({ stage_id: st.id, code: v.code, name: nul(v.name), grade: int(v.grade), section: nul(v.section),
      student_count: int(v.student_count), homeroom_code: nul(v.homeroom_code), print_notes: nul(v.print_notes), sort_order: (int(v.grade) ?? 0) * 20 });
  });

  // ---------- الأنصبة ----------
  const fileReqs = new Set<string>();
  run("requirements", (r, v, err, warn) => {
    const st = stageOf(v.stage);
    if (!st) return err(`المرحلة «${v.stage}» غير موجودة`, "stage");
    const cls = classrooms?.find((c) => c.stage_id === st.id && c.code === v.classroom_code);
    if (!cls && !fileClasses.has(`${st.id}|${v.classroom_code}`)) err(`الفصل ${v.classroom_code} غير موجود في المرحلة`, "classroom_code");
    if (!subjectExists(st.id, v.subject_code)) err(`المادة ${v.subject_code} غير موجودة في المرحلة`, "subject_code");
    const k = `${st.id}|${v.classroom_code}|${v.subject_code}`;
    if (fileReqs.has(k)) return err("الفصل والمادة مكرران في الملف", "subject_code");
    range(v.weekly_periods, 0, 20, "الحصص الأسبوعية", "weekly_periods", err);
    range(v.double_periods, 0, 10, "المتصلة", "double_periods", err);
    if (Number(v.double_periods || 0) * 2 > Number(v.weekly_periods)) err("المتصلة × 2 أكثر من الحصص الأسبوعية", "double_periods");
    if (v.teacher_code) {
      const t = teacherInfo(v.teacher_code);
      if (!t) err(`المعلم ${v.teacher_code} غير موجود`, "teacher_code");
      else {
        if (!t.stages.has(st.id)) err(`المعلم ${v.teacher_code} غير مرتبط بهذه المرحلة`, "teacher_code");
        if (!t.subjects.has(`${st.id}|${v.subject_code}`)) err(`المعلم ${v.teacher_code} غير مؤهل لمادة ${v.subject_code}`, "teacher_code");
      }
    } else warn("بدون معلم: سيختار المحرك من المؤهلين");
    const subj = subjects?.find((s) => s.stage_id === st.id && s.code === v.subject_code);
    r.status = cls && subj && reqs?.some((q) => q.classroom_id === cls.id && q.subject_id === subj.id) ? "update" : "new";
    if (r.errors.length) return;
    fileReqs.add(k);
    payload.requirements.push({ stage_id: st.id, classroom_code: v.classroom_code, subject_code: v.subject_code,
      weekly_periods: int(v.weekly_periods), double_periods: int(v.double_periods), teacher_code: nul(v.teacher_code) });
  });

  for (const k of Object.keys(missingHeaders) as SheetKey[]) if (missingHeaders[k]?.length) preview.ok = false;
  return { preview, payload };
}
