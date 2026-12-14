import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { EngineError } from "@/lib/engine";
import { ExportError, buildDoc, fileName } from "@/lib/reports/build";
import { createClient } from "@/lib/supabase/server";

const ENGINE_URL = process.env.ENGINE_URL ?? "http://127.0.0.1:8000";
const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;

/**
 * تصدير جدول أو تقرير إلى Excel/PDF:
 * /api/export?v=<إصدار>&format=xlsx|pdf&view=class|teacher|…|school&stage=&id=&all=1
 * /api/export?v=<إصدار>&format=pdf&report=loads|last|fairness|conflicts|unassigned&stage=
 */
export async function GET(req: NextRequest) {
  const profile = await getProfile().catch(() => null);
  if (!profile) return NextResponse.json({ error: "سجّل الدخول أولًا" }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") === "pdf" ? "pdf" : sp.get("format") === "xlsx" ? "xlsx" : null;
  const version = sp.get("v");
  if (!format || !version || !/^[0-9a-f-]{36}$/i.test(version)) return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });

  try {
    const { doc } = await buildDoc({ version, view: sp.get("view") ?? undefined, report: sp.get("report") ?? undefined,
      stage: sp.get("stage") ?? undefined, id: sp.get("id") ?? undefined, all: sp.get("all") === "1" }, profile);
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (process.env.ENGINE_API_KEY) headers["x-engine-key"] = process.env.ENGINE_API_KEY;
    let res: Response;
    try {
      res = await fetch(`${ENGINE_URL}/export`, { method: "POST", headers, body: JSON.stringify({ format, doc }),
        cache: "no-store", signal: AbortSignal.timeout(120_000) });
    } catch {
      throw new EngineError("تعذّر الاتصال بمحرك الجدولة لإنشاء الملف. تأكد من تشغيله.");
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new EngineError(typeof body?.detail === "string" ? body.detail : `خطأ من المحرك (${res.status})`);
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    // التصدير عملية تُسجَّل (من صدّر ماذا ومتى)
    const sb = await createClient();
    await sb.rpc("log_export", { p_version: version, p_details: { format, title: doc.title, pages: doc.pages.length } });
    return new NextResponse(buf, { headers: {
      "Content-Type": MIME[format],
      // اسم لاتيني احتياطي ثم الاسم العربي (RFC 6266/5987)؛ المتصفحات الحديثة تأخذ العربي
      "Content-Disposition": `attachment; filename="ajyal-${format === "pdf" ? "report" : "sheet"}.${format}"; filename*=UTF-8''${encodeURIComponent(fileName(doc.filename, format))}`,
      "Cache-Control": "no-store",
    } });
  } catch (e) {
    const status = e instanceof ExportError ? e.status : e instanceof EngineError ? 502 : 500;
    if (!(e instanceof ExportError) && !(e instanceof EngineError)) console.error(e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "تعذّر التصدير" }, { status });
  }
}
