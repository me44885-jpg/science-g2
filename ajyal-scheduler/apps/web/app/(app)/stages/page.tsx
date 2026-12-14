import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getProfile } from "@/lib/auth";
import { STAGE_CODES, getStages } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { WEEKDAYS } from "@/lib/utils";
import { PeriodsEditor } from "./periods-editor";
import { NewProfileButton, NewStageButton, ProfileToolbar, StageActions } from "./stage-client";

export default async function StagesPage({ searchParams }: { searchParams: Promise<{ profile?: string }> }) {
  const [profile, stages, sp] = await Promise.all([getProfile(), getStages(), searchParams]);
  const supabase = await createClient();
  const ids = stages.map((s) => s.id);
  const [{ data: days }, { data: profiles }, { data: periods }] = await Promise.all([
    supabase.from("stage_days").select("stage_id, weekday, is_active").in("stage_id", ids),
    supabase.from("timing_profiles").select("id, stage_id, name, is_default, is_active, valid_from, valid_to").in("stage_id", ids).order("created_at"),
    supabase.from("periods").select("timing_profile_id, seq, kind, label, start_time, end_time").is("weekday", null).order("seq"),
  ]);
  const canEdit = profile.can_write;
  const used = new Set(stages.map((s) => s.code));

  return (
    <>
      <PageHeader title="المراحل وأوقات الحصص"
        description="لكل مرحلة أيامها وأوقات حصصها وفسحها المستقلة؛ ويمكن إضافة أكثر من توقيت (شتوي/صيفي) دون إعادة إنشاء الجدول"
        actions={canEdit && used.size < 4 ? <NewStageButton codes={STAGE_CODES.filter((c) => !used.has(c.value))} nextOrder={stages.length + 1} /> : null} />

      {stages.map((st) => {
        const active = (days ?? []).filter((d) => d.stage_id === st.id && d.is_active).map((d) => d.weekday).sort();
        const sprofiles = (profiles ?? []).filter((p) => p.stage_id === st.id);
        const current = sprofiles.find((p) => p.id === sp.profile) ?? sprofiles.find((p) => p.is_default) ?? sprofiles[0];
        return (
          <Card key={st.id} className="overflow-hidden">
            <div className="h-1.5" style={{ background: st.color }} />
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <h2 className="text-lg font-bold text-navy">{st.name}</h2>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((d, i) => <Badge key={d} variant={active.includes(i) ? "default" : "muted"}>{d}</Badge>)}
                  {st.transition_minutes ? <Badge variant="warning">انتقال {st.transition_minutes} د</Badge> : null}
                </div>
              </div>
              <StageActions stage={st} weekdays={active} canEdit={canEdit}
                codes={STAGE_CODES.filter((c) => c.value === st.code || !used.has(c.value))} />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 border-b pb-3">
                {sprofiles.map((p) => (
                  <a key={p.id} href={`/stages?profile=${p.id}`}
                    className={`rounded-lg px-3 py-1.5 text-sm ${p.id === current?.id ? "bg-navy text-white" : "bg-muted hover:bg-muted/70"}`}>
                    {p.name}
                  </a>
                ))}
                {canEdit ? <NewProfileButton stageId={st.id} others={sprofiles.map((p) => ({ value: p.id, label: p.name }))} /> : null}
              </div>
              {current ? (
                <div className="space-y-3">
                  <ProfileToolbar stageId={st.id} profile={current} canEdit={canEdit}
                    others={sprofiles.filter((p) => p.id !== current.id).map((p) => ({ value: p.id, label: p.name }))} />
                  <PeriodsEditor key={current.id + JSON.stringify((periods ?? []).filter((x) => x.timing_profile_id === current.id))}
                    profileId={current.id} canEdit={canEdit}
                    initial={(periods ?? []).filter((x) => x.timing_profile_id === current.id)
                      .map(({ kind, label, start_time, end_time }) => ({ kind, label, start_time, end_time }))} />
                </div>
              ) : <p className="text-sm text-muted-foreground">لا يوجد ملف توقيت.</p>}
            </CardContent>
          </Card>
        );
      })}
      {!stages.length ? <Card className="p-8 text-center text-muted-foreground">لا توجد مراحل. أضف أول مرحلة.</Card> : null}
    </>
  );
}
