"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Play, Save, SearchCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { keepValues } from "@/components/crud/form-dialog";
import { IssueList, type Issue } from "@/components/schedule/issue-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { TD, TR } from "@/components/ui/table";
import { VERSION_KINDS } from "@/lib/labels";
import { deleteRun, runPreflight, saveRule, startRun, type PreflightResult } from "./actions";

type RunPoll = { id: string; status: string; progress: number; progress_message: string | null; version_id: string | null; error: string | null };

const TIME_LIMITS = [
  { value: 30, label: "30 ثانية (تجربة سريعة)" },
  { value: 120, label: "دقيقتان (موصى به)" },
  { value: 300, label: "5 دقائق (جودة أعلى)" },
  { value: 600, label: "10 دقائق (أفضل جودة)" },
];

export function GenerateForm({ stages, runningId }: { stages: { id: string; name: string }[]; runningId: string | null }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(stages.map((s) => s.id));
  const [pre, setPre] = useState<PreflightResult | null>(null);
  const [checking, startCheck] = useTransition();
  const [state, formAction, pending] = useActionState(startRun, {});
  const [runId, setRunId] = useState<string | null>(runningId);
  const [poll, setPoll] = useState<RunPoll | null>(null);

  useEffect(() => {
    if (state.error) toast.error(state.error);
    else if (state.ok && state.id) { toast.success(state.message ?? "بدأ إنشاء الجدول"); setRunId(state.id); }
  }, [state]);

  // متابعة التقدم كل ثانيتين حتى انتهاء التشغيل
  useEffect(() => {
    if (!runId) return;
    let stop = false;
    const tick = async () => {
      const res = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
      if (!res.ok || stop) return;
      const r = (await res.json()) as RunPoll;
      setPoll(r);
      if (r.status === "running" || r.status === "queued") { setTimeout(tick, 2000); return; }
      if (r.status.startsWith("complete")) toast.success("اكتمل إنشاء الجدول");
      else toast.error(r.error ?? "تعذّر إنشاء الجدول — راجع الأسباب");
      router.push(`/generate/${r.id}`);
    };
    tick();
    return () => { stop = true; };
  }, [runId, router]);

  const busy = !!runId && (!poll || poll.status === "running" || poll.status === "queued");
  const hardCount = pre?.issues?.filter((i) => i.severity === "hard").length ?? 0;

  return (
    <form method="post" className="space-y-5" onSubmit={keepValues(formAction)}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">المراحل</legend>
        <div className="flex flex-wrap gap-3">
          {stages.map((s) => (
            <label key={s.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
              <input type="checkbox" name="stage_ids" value={s.id} checked={selected.includes(s.id)} disabled={busy}
                onChange={(e) => { setPre(null); setSelected((x) => e.target.checked ? [...x, s.id] : x.filter((i) => i !== s.id)); }} />
              {s.name}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">اختر المرحلتين معًا ليُراعى المعلم المشترك بينهما في جدول واحد.</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm"><span className="font-medium">اسم الإصدار</span>
          <Input name="version_name" placeholder="مثال: الجدول الأول — الفصل الدراسي الأول" disabled={busy} /></label>
        <label className="space-y-1 text-sm"><span className="font-medium">نوع الإصدار</span>
          <select name="kind" className="h-10 w-full rounded-lg border bg-card px-3" disabled={busy} defaultValue="regular">
            {VERSION_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select></label>
        <label className="space-y-1 text-sm"><span className="font-medium">مهلة البحث عن أفضل حل</span>
          <select name="time_limit" className="h-10 w-full rounded-lg border bg-card px-3" disabled={busy} defaultValue="120">
            {TIME_LIMITS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select></label>
        <label className="space-y-1 text-sm"><span className="font-medium">ملاحظات (اختياري)</span>
          <Input name="notes" disabled={busy} /></label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={checking || busy || !selected.length}
          onClick={() => startCheck(async () => { const r = await runPreflight(selected); setPre(r); if (r.error) toast.error(r.error); })}>
          {checking ? <Loader2 className="animate-spin" /> : <SearchCheck />} الفحص المسبق
        </Button>
        <Button type="submit" disabled={pending || busy || !selected.length || hardCount > 0}>
          {pending || busy ? <Loader2 className="animate-spin" /> : <Play />} إنشاء الجدول
        </Button>
      </div>

      {busy ? (
        <div className="space-y-2 rounded-lg border bg-muted/40 p-4" aria-live="polite">
          <div className="flex justify-between text-sm"><span className="font-medium">{poll?.progress_message ?? "يبدأ المحرك…"}</span><span>{poll?.progress ?? 0}%</span></div>
          <Progress value={poll?.progress ?? 0} />
          <p className="text-xs text-muted-foreground">يمكنك مغادرة الصفحة؛ يستمر المحرك في العمل وتظهر النتيجة في سجل التشغيل.</p>
        </div>
      ) : null}

      {pre && !pre.error ? (
        <div className="rounded-lg border">
          <div className={`flex items-center gap-2 border-b p-3 text-sm font-medium ${hardCount ? "text-destructive" : "text-success"}`}>
            {hardCount ? null : <CheckCircle2 className="size-4" />}
            {hardCount ? `يجب معالجة ${hardCount} مشكلة قبل إنشاء الجدول` : "البيانات جاهزة لإنشاء الجدول"}
            {pre.summary ? <span className="ms-auto text-xs font-normal text-muted-foreground">
              {pre.summary.classrooms} فصلًا · {pre.summary.teachers} معلمًا ({pre.summary.shared_teachers} مشترك) · {pre.summary.lessons} حصة · {pre.summary.duties} مناوبة</span> : null}
          </div>
          <IssueList issues={(pre.issues ?? []).filter((i) => i.severity !== "info") as Issue[]} limit={30} />
        </div>
      ) : null}
    </form>
  );
}

type Rule = { id: string; code: string; name: string; description: string | null; is_hard: boolean; is_enabled: boolean; weight: number };
const TOGGLEABLE_HARD = ["duty_requires_free_adjacent", "subject_max_per_day", "double_periods", "teacher_daily_max"];

export function RuleRow({ rule }: { rule: Rule }) {
  const [state, formAction, pending] = useActionState(saveRule, {});
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (state.error) toast.error(state.error);
    else if (state.ok) { toast.success(state.message ?? "تم الحفظ"); setDirty(false); }
  }, [state]);
  const locked = rule.is_hard && !TOGGLEABLE_HARD.includes(rule.code);
  const formId = `rule-${rule.id}`;
  return (
    <TR>
      <TD>
        <form id={formId} method="post" onSubmit={keepValues(formAction)} onChange={() => setDirty(true)}>
          <input type="hidden" name="id" value={rule.id} />
          {rule.is_hard ? <input type="hidden" name="weight" value="0" /> : null}
        </form>
        <div className="font-medium">{rule.name}</div>
        {rule.description ? <div className="text-xs text-muted-foreground">{rule.description}</div> : null}
      </TD>
      <TD>
        <input type="checkbox" form={formId} name="is_enabled" defaultChecked={rule.is_enabled} disabled={locked}
          aria-label={`تفعيل ${rule.name}`} onChange={() => setDirty(true)} title={locked ? "قيد أساسي لا يُعطّل" : undefined} />
      </TD>
      {!rule.is_hard ? (
        <TD><Input form={formId} name="weight" type="number" min={0} max={1000} defaultValue={rule.weight} className="h-8 w-20"
          aria-label={`وزن ${rule.name}`} onChange={() => setDirty(true)} /></TD>
      ) : null}
      <TD>
        {dirty ? <Button form={formId} type="submit" size="sm" variant="outline" disabled={pending} aria-label={`حفظ ${rule.name}`}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}</Button> : null}
      </TD>
    </TR>
  );
}

export function DeleteRunButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" size="icon" className="ms-1 size-7 text-destructive" aria-label="حذف السجل" disabled={pending}
      onClick={() => { if (confirm("حذف سجل التشغيل؟")) start(async () => { const r = await deleteRun(id); if (r.error) toast.error(r.error); else toast.success(r.message ?? "تم"); }); }}>
      {pending ? <Loader2 className="animate-spin" /> : <Trash2 />}
    </Button>
  );
}
