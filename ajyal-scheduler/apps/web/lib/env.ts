/**
 * عناوين ومفاتيح الخادم تُقرأ وقت التشغيل (لا وقت البناء)، فتعمل صورة Docker نفسها في أي مدرسة.
 * المتصفح لا يتصل بـ Supabase مباشرة أبدًا؛ كل الاتصال من خادم التطبيق داخل الشبكة.
 */
export const env = {
  supabaseUrl: () => process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  anonKey: () => process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  serviceKey: () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  engineUrl: () => process.env.ENGINE_URL ?? "http://127.0.0.1:8000",
  engineKey: () => process.env.ENGINE_API_KEY,
};
