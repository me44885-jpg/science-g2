import { NextResponse, type NextRequest } from "next/server";
import { storageUrl } from "@/lib/logo";

const ALLOWED = /^branding\/[0-9a-f-]{36}\/[\w.-]+\.(png|jpe?g|webp|svg)$/i;

/** يخدم الشعارات المرفوعة من التخزين الداخلي (حاوية branding العامة فقط) */
export async function GET(_: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const rel = (await ctx.params).path.join("/");
  if (!ALLOWED.test(rel)) return new NextResponse(null, { status: 404 });
  const res = await fetch(storageUrl("/files/" + rel), { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) return new NextResponse(null, { status: 404 });
  const type = res.headers.get("content-type") ?? "application/octet-stream";
  return new NextResponse(res.body, {
    headers: {
      "content-type": type,
      "cache-control": "public, max-age=86400, immutable",
      "x-content-type-options": "nosniff",
      ...(type.includes("svg") ? { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
    },
  });
}
