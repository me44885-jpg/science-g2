import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { EngineError, engineFetch, type JobState } from "@/lib/engine";
import { createClient } from "@/lib/supabase/server";

const COLS = "id, status, progress, progress_message, version_id, error, summary, fairness_score";
const now = () => new Date().toISOString();

/**
 * متابعة تشغيل: يسأل المحرك عن المهمة ويحدّث التقدم، وعند الانتهاء يحفظ النتيجة مرة واحدة
 * (save_run_result يقفل الصف ويتجاهل الطلبات المتزامنة المكررة).
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getProfile();
  if (profile.role_code !== "admin" && profile.role_code !== "scheduler") {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }
  const sb = await createClient();
  const { data: run } = await sb.from("schedule_runs").select(`${COLS}, engine_job_id, created_at`).eq("id", id).maybeSingle();
  if (!run) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  if (!["queued", "running"].includes(run.status) || !run.engine_job_id) {
    return NextResponse.json(strip(run));
  }

  let job: JobState;
  try {
    job = await engineFetch<JobState>(`/jobs/${run.engine_job_id}`);
  } catch (e) {
    const msg = e instanceof EngineError ? e.message : "تعذّر الاتصال بالمحرك";
    // 404: أُعيد تشغيل المحرك وضاعت المهمة
    if (/غير موجودة/.test(msg)) {
      await sb.from("schedule_runs").update({ status: "failed", error: msg, finished_at: now(), progress: 100 }).eq("id", id);
      return NextResponse.json({ ...strip(run), status: "failed", error: msg });
    }
    return NextResponse.json({ ...strip(run), progress_message: msg });
  }

  if (job.status === "done" && job.result) {
    const { error } = await sb.rpc("save_run_result", { p_run: id, p: job.result as never });
    if (error) {
      await sb.from("schedule_runs").update({ status: "failed", error: `تعذّر حفظ النتيجة: ${error.message}`, finished_at: now(), progress: 100 }).eq("id", id);
    }
    const { data: fresh } = await sb.from("schedule_runs").select(COLS).eq("id", id).single();
    return NextResponse.json(fresh);
  }
  if (job.status === "error") {
    await sb.from("schedule_runs").update({ status: "failed", error: job.message, finished_at: now(), progress: 100 }).eq("id", id);
    return NextResponse.json({ ...strip(run), status: "failed", error: job.message });
  }
  if (job.progress !== run.progress || job.message !== run.progress_message) {
    await sb.from("schedule_runs").update({ progress: Math.max(1, Math.min(99, job.progress)), progress_message: job.message }).eq("id", id);
  }
  return NextResponse.json({ ...strip(run), progress: job.progress, progress_message: job.message });
}

function strip<T extends { engine_job_id?: unknown; created_at?: unknown }>(r: T) {
  const rest = { ...r };
  delete rest.engine_job_id; delete rest.created_at;
  return rest;
}
