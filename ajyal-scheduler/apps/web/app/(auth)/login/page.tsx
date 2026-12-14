import Image from "next/image";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <Image src="/brand/logo.webp" alt="شعار مدارس أجيال المواهب" width={96} height={96} priority />
            <h1 className="text-2xl font-bold text-navy">جدول أجيال المواهب</h1>
            <p className="text-sm text-muted-foreground">إدارة الجداول المدرسية والمناوبات الذكية</p>
          </div>
          <LoginForm next={next} />
        </div>
      </section>
      <section className="relative hidden overflow-hidden bg-navy lg:flex lg:items-center lg:justify-center">
        <div className="absolute -left-24 -top-24 size-96 rounded-full bg-primary/40 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 size-96 rounded-full bg-brand-orange/30 blur-3xl" />
        <div className="relative max-w-md space-y-4 p-10 text-white">
          <p className="text-3xl font-bold leading-relaxed">جدول عادل بلا تعارض،<br />لكل معلم وكل فصل.</p>
          <ul className="space-y-2 text-white/80">
            <li>• محرك جدولة ذكي يراعي القيود الإلزامية والتفضيلية</li>
            <li>• المعلم المشترك بين المراحل سجل واحد بلا تعارض زمني</li>
            <li>• توزيع عادل للمناوبات والحصص الأخيرة</li>
          </ul>
        </div>
      </section>
    </main>
  );
}
