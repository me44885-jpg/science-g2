import { LogOut } from "lucide-react";
import { Sidebar } from "@/components/layout/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentYear, getProfile } from "@/lib/auth";
import { logout } from "../(auth)/login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [profile, year] = await Promise.all([getProfile(), getCurrentYear()]);
  const logo = profile.logo_path?.startsWith("http") ? profile.logo_path : "/brand/logo.webp";
  return (
    <div className="flex min-h-screen">
      <Sidebar role={profile.role_code} schoolName={profile.school_name} logo={logo} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-card/90 px-4 pr-16 backdrop-blur lg:pr-6">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">العام الدراسي:</span>
            <span className="font-semibold">{year?.name ?? "غير محدد"}</span>
            {year?.is_demo ? <Badge variant="warning">بيانات تجريبية</Badge> : null}
          </div>
          <div className="flex items-center gap-3">
            <div className="text-end leading-tight">
              <p className="text-sm font-medium">{profile.full_name}</p>
              <p className="text-xs text-muted-foreground">{profile.role_name}</p>
            </div>
            <form action={logout}>
              <Button variant="ghost" size="icon" aria-label="تسجيل الخروج" title="تسجيل الخروج"><LogOut /></Button>
            </form>
          </div>
        </header>
        <main className="flex-1 space-y-6 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
