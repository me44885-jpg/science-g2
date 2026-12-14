import "server-only";
import { createClient } from "@/lib/supabase/server";

/** عنوان محرك الجدولة (FastAPI) — على الخادم فقط */
const ENGINE_URL = process.env.ENGINE_URL ?? "http://127.0.0.1:8000";

export type EngineIssue = {
  severity: "hard" | "soft" | "info";
  code: string;
  message: string;
  suggestion?: string;
  details?: Record<string, unknown>;
};

export class EngineError extends Error {}

export async function engineFetch<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (process.env.ENGINE_API_KEY) headers["x-engine-key"] = process.env.ENGINE_API_KEY;
  let res: Response;
  try {
    res = await fetch(ENGINE_URL + path, {
      ...init,
      headers,
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new EngineError("تعذّر الاتصال بمحرك الجدولة. تأكد من تشغيله (انظر دليل التشغيل).");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new EngineError(typeof body?.detail === "string" ? body.detail : `خطأ من المحرك (${res.status})`);
  return body as T;
}

/** الجداول التي يحتاجها المحرك؛ كل منطق النمذجة في المحرك نفسه */
const TABLES = [
  "stages", "stage_days", "timing_profiles", "periods", "subjects", "classrooms", "rooms",
  "teachers", "teacher_stage_assignments", "teacher_subjects", "teacher_availability", "teacher_preferences",
  "class_subject_requirements", "duty_locations", "duty_periods", "duty_requirements", "scheduling_rules",
] as const;
type TableName = (typeof TABLES)[number];

/** يقرأ كل الصفوف على دفعات (حد Supabase الافتراضي 1000 صف للطلب) */
export async function loadEngineTables(yearId: string): Promise<Record<TableName, Record<string, unknown>[]>> {
  const sb = await createClient();
  const out = {} as Record<TableName, Record<string, unknown>[]>;
  await Promise.all(TABLES.map(async (t) => {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += 1000) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q = (sb.from(t) as any).select("*").order("id").range(from, from + 999);
      if (t === "stages" || t === "scheduling_rules") q = q.eq("academic_year_id", yearId);
      const { data, error } = await q;
      if (error) throw new EngineError(`تعذّر قراءة ${t}: ${error.message}`);
      rows.push(...(data as Record<string, unknown>[]));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }));
  // التوقيت غير النشط لا يُستخدم
  out.timing_profiles = out.timing_profiles.filter((p) => p.is_active !== false);
  return out;
}

export type JobState = {
  status: "queued" | "running" | "done" | "error";
  progress: number;
  message: string;
  result?: Record<string, unknown> & { status: string };
};
