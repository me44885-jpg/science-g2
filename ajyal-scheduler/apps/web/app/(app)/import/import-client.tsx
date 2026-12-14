"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, CircleAlert, FileSpreadsheet, Loader2, RefreshCw, TriangleAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { SHEETS, type Preview, type RawSheets, type SheetKey } from "@/lib/excel/spec";
import { commitImport, revalidateRows, uploadExcel } from "./actions";

const STATUS = { new: { label: "جديد", v: "success" }, update: { label: "تحديث", v: "navy" }, error: { label: "خطأ", v: "destructive" } } as const;

export function ImportClient() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [tab, setTab] = useState<SheetKey>("teachers");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [skipErrors, setSkipErrors] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<Record<string, { new: number; updated: number }> | null>(null);
  const [pending, start] = useTransition();

  const toRaw = (p: Preview): RawSheets => Object.fromEntries(Object.entries(p.sheets).map(([k, rows]) => [k, rows!.map(({ row, values }) => ({ row, values }))]));

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData(); fd.set("file", file);
    setResult(null);
    start(async () => {
      const r = await uploadExcel(fd);
      if (r.error) return void toast.error(r.error);
      setPreview(r.preview!); setDirty(false);
      const first = SHEETS.find((s) => r.preview!.sheets[s.key]?.some((x) => x.errors.length)) ?? SHEETS.find((s) => r.preview!.sheets[s.key]?.length);
      if (first) setTab(first.key);
      if (r.unknownSheets?.length) toast.warning(`أوراق لم يُتعرّف عليها وتم تجاهلها: ${r.unknownSheets.join("، ")}`);
      toast.success("تمت قراءة الملف — راجع المعاينة قبل الحفظ");
    });
  };

  const edit = (sheet: SheetKey, i: number, key: string, value: string) => {
    setPreview((p) => p && ({ ...p, sheets: { ...p.sheets, [sheet]: p.sheets[sheet]!.map((r, j) => (j === i ? { ...r, values: { ...r.values, [key]: value } } : r)) } }));
    setDirty(true);
  };
  const recheck = () => start(async () => {
    const r = await revalidateRows(toRaw(preview!));
    if (r.error) return void toast.error(r.error);
    setPreview({ ...r.preview!, missingHeaders: preview!.missingHeaders }); setDirty(false);
    toast.success("أُعيد التحقق");
  });
  const commit = () => {
    if (!confirm("سيتم حفظ الصفوف السليمة (إضافة وتحديث فقط، دون حذف أي بيانات حالية). متابعة؟")) return;
    start(async () => {
      const r = await commitImport(toRaw(preview!), skipErrors);
      if (r.error) return void toast.error(r.error);
      toast.success(r.message); setResult(r.stats ?? null); setPreview(null);
    });
  };

  const all = preview ? SHEETS.flatMap((s) => preview.sheets[s.key] ?? []) : [];
  const counts = { new: all.filter((r) => r.status === "new").length, update: all.filter((r) => r.status === "update").length,
    error: all.filter((r) => r.status === "error").length, warn: all.filter((r) => r.warnings.length).length };
  const spec = SHEETS.find((s) => s.key === tab)!;
  const rows = (preview?.sheets[tab] ?? []).map((r, i) => ({ r, i })).filter(({ r }) => !onlyIssues || r.errors.length || r.warnings.length);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <label className={cn("flex flex-1 cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-5 transition-colors hover:border-primary hover:bg-primary/5", pending && "pointer-events-none opacity-60")}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
            {pending ? <Loader2 className="size-8 animate-spin text-primary" /> : <Upload className="size-8 text-primary" />}
            <div>
              <p className="font-semibold">اسحب ملف Excel هنا أو اضغط للاختيار</p>
              <p className="text-xs text-muted-foreground">‎.xlsx حتى 5 ميجابايت · أوراق: المعلمون، المواد، الفصول، الأنصبة (يمكن رفع بعضها فقط)</p>
            </div>
            <input type="file" accept=".xlsx" className="sr-only" data-testid="excel-input"
              onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <div className="flex flex-col gap-2">
            <Button asChild variant="outline"><a href="/api/excel?empty=1"><FileSpreadsheet /> تنزيل قالب فارغ</a></Button>
            <Button asChild variant="outline"><a href="/api/excel"><FileSpreadsheet /> تصدير البيانات الحالية</a></Button>
          </div>
        </CardContent>
      </Card>

      {result ? (
        <Card className="border-success/40 bg-success/5">
          <CardContent className="space-y-2 p-4">
            <p className="flex items-center gap-2 font-semibold text-success"><CheckCircle2 /> اكتمل الاستيراد</p>
            <div className="flex flex-wrap gap-2 text-sm">
              {SHEETS.map((s) => result[s.key] ? <Badge key={s.key} variant="muted">{s.title}: {result[s.key].new} جديد · {result[s.key].updated} محدَّث</Badge> : null)}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {preview ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">{counts.new} جديد</Badge>
            <Badge variant="navy">{counts.update} تحديث</Badge>
            <Badge variant={counts.error ? "destructive" : "muted"}>{counts.error} خطأ</Badge>
            <Badge variant={counts.warn ? "warning" : "muted"}>{counts.warn} تحذير</Badge>
            <div className="flex-1" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} className="accent-[var(--primary)]" /> المشكلات فقط</label>
          </div>
          {Object.entries(preview.missingHeaders).filter(([, v]) => v?.length).map(([k, v]) => (
            <p key={k} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              ورقة «{SHEETS.find((s) => s.key === k)?.title}» ينقصها أعمدة إلزامية: {v!.join("، ")}
            </p>))}
          <div className="flex flex-wrap gap-1 border-b">
            {SHEETS.map((s) => {
              const rs = preview.sheets[s.key]; if (!rs?.length) return null;
              const e = rs.filter((r) => r.errors.length).length;
              return <button key={s.key} onClick={() => setTab(s.key)}
                className={cn("-mb-px border-b-2 px-4 py-2 text-sm", tab === s.key ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground")}>
                {s.title} <span className="tabular">({rs.length})</span>{e ? <span className="ms-1 text-destructive">• {e}</span> : null}
              </button>;
            })}
          </div>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead><tr className="bg-muted/60 text-xs">
                <th className="p-2">السطر</th><th className="p-2">الحالة</th>
                <th className="min-w-72 p-2 text-right">الملاحظات</th>
                {spec.cols.map((c) => <th key={c.key} className="whitespace-nowrap p-2 text-right font-medium">{c.header}{c.required ? " *" : ""}</th>)}
              </tr></thead>
              <tbody>
                {rows.map(({ r, i }) => (
                  <tr key={r.row} className={cn("border-t align-top", r.status === "error" && "bg-destructive/5")}>
                    <td className="tabular p-2 text-center text-muted-foreground">{r.row}</td>
                    <td className="p-2"><Badge variant={STATUS[r.status].v}>{STATUS[r.status].label}</Badge></td>
                    <td className="space-y-0.5 p-2 text-xs">
                      {r.errors.map((m, k) => <p key={k} className="flex gap-1 text-destructive"><CircleAlert className="size-3.5 shrink-0" />{m}</p>)}
                      {r.warnings.map((m, k) => <p key={k} className="flex gap-1 text-brand-orange"><TriangleAlert className="size-3.5 shrink-0" />{m}</p>)}
                    </td>
                    {spec.cols.map((c) => (
                      <td key={c.key} className="p-1">
                        <input value={r.values[c.key] ?? ""} onChange={(e) => edit(tab, i, c.key, e.target.value)} aria-label={`${c.header} سطر ${r.row}`}
                          className={cn("h-8 w-full min-w-20 rounded border border-transparent bg-transparent px-2 hover:border-border focus:border-primary focus:outline-none",
                            r.cellErrors.includes(c.key) && "border-destructive bg-destructive/10")} />
                      </td>))}
                  </tr>))}
                {!rows.length ? <tr><td colSpan={spec.cols.length + 3} className="p-6 text-center text-muted-foreground">لا توجد صفوف</td></tr> : null}
              </tbody>
            </table>
          </div>
          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur">
            <Button variant="outline" onClick={recheck} disabled={pending}><RefreshCw className={cn(pending && "animate-spin")} /> إعادة التحقق{dirty ? " (توجد تعديلات)" : ""}</Button>
            {counts.error ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={skipErrors} onChange={(e) => setSkipErrors(e.target.checked)} className="accent-[var(--primary)]" />
              تخطَّ الصفوف التي بها أخطاء ({counts.error}) واستورد السليمة فقط</label> : null}
            <div className="flex-1" />
            <Button variant="ghost" onClick={() => setPreview(null)}>إلغاء</Button>
            <Button onClick={commit} disabled={pending || dirty || (counts.error > 0 && !skipErrors) || counts.new + counts.update === 0}>
              {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} اعتماد الاستيراد ({counts.new + counts.update})
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
