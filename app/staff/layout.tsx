import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { supabaseServer } from "@/lib/supabase-server";
import ResponsiveTables from "@/components/ResponsiveTables";
import TextSize from "@/components/simple/TextSize";
import ExecCopilot from "@/components/brain/ExecCopilot";

async function signOut() { "use server"; await (await supabaseServer()).auth.signOut(); redirect(`/m/${BRAND.slug}`); }

/** Mayor/admin sessions get the floating executive copilot on every workspace page; no redirect here (login lives under /staff). */
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  let show = false, signedIn = false;
  try {
    const sb = await supabaseServer();
    const { data: { user } } = await sb.auth.getUser();
    signedIn = !!user;
    if (user) { const { data } = await sb.from("staff_member").select("role,must_change_password").eq("user_id", user.id); show = !!data?.some((r: any) => (r.role === "mayor" || r.role === "admin") && !r.must_change_password); }
  } catch { /* no copilot without a verified session */ }
  return <>{signedIn && <form action={signOut} className="fixed start-3 top-3 z-50 print:hidden"><button aria-label="تسجيل الخروج" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border bg-background/95 px-3 text-sm font-semibold shadow-sm backdrop-blur active:bg-muted"><LogOut className="size-4" aria-hidden />خروج</button></form>}{children}<ResponsiveTables /><TextSize />{show && <Suspense fallback={null}><ExecCopilot /></Suspense>}</>;
}
