import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/supabase-server";
import StaffHeader from "@/components/StaffHeader";
import { SUB_ERR, subErr } from "@/lib/subscription";

export const dynamic = "force-dynamic";
export const metadata = { title: "مشغّلو المنصة — BALADI ONE", referrer: "no-referrer" as const, robots: { index: false } };
const fmt = (d: string) => new Intl.DateTimeFormat("ar-LB", { timeZone: "Asia/Beirut", dateStyle: "medium" }).format(new Date(d));

async function add(fd: FormData) {
  "use server";
  const { sb } = await requireStaff();
  const { error } = await sb.rpc("owner_add_operator", { p_email: String(fd.get("email") ?? ""), p_name: String(fd.get("name") ?? "") });
  revalidatePath("/staff/admin/operators");
  redirect(error ? `/staff/admin/operators?e=${subErr(error.message)}` : "/staff/admin/operators?ok=1");
}
async function remove(userId: string) {
  "use server";
  const { sb } = await requireStaff();
  const { error } = await sb.rpc("owner_remove_operator", { p_user: userId });
  revalidatePath("/staff/admin/operators");
  redirect(error ? `/staff/admin/operators?e=${subErr(error.message)}` : "/staff/admin/operators?ok=2");
}

/** Platform owner only (the RPCs refuse everyone else; the redirect is a courtesy). */
export default async function Operators({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { sb } = await requireStaff();
  const { data: owner } = await sb.rpc("is_platform_owner");
  if (owner !== true) redirect("/staff");
  const sp = await searchParams;
  const { data } = await sb.rpc("owner_list_operators");
  const rows = (data ?? []) as { user_id: string; email: string; display_name: string | null; created_at: string }[];
  return (
    <><StaffHeader back="/staff/admin" backLabel="الإدارة" />
    <main dir="rtl" lang="ar" className="mx-auto max-w-3xl space-y-4 p-4 md:p-8">
      <h1 className="text-2xl font-bold">مشغّلو المنصة</h1>
      <p className="text-sm leading-6 text-muted-foreground">المشغّل شخص تثق به يتابع تسجيل البلديات الجديدة ويضبط مدة اشتراك كل بلدية وحصتها الشهرية من المساعد الذكي. لا يرى بيانات البلديات ولا نصوصها القانونية ولا أي مراجعة. لا يضيف مشغّلين آخرين. يجب أن يكون له حساب دخول موجود.</p>
      {sp.e && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{SUB_ERR[sp.e] ?? SUB_ERR.failed}</p>}
      {sp.ok && <p role="status" className="rounded-xl bg-accent p-3 text-sm font-semibold text-primary">{sp.ok === "1" ? "أُضيف المشغّل." : "أُزيل المشغّل."}</p>}
      <form action={add} className="grid gap-3 rounded-2xl border bg-background p-4 sm:grid-cols-[1fr_1fr_auto]">
        <input name="email" type="email" required dir="ltr" placeholder="بريد حساب المشغّل" aria-label="بريد المشغّل" className="min-h-12 rounded-xl border-2 bg-background px-3" />
        <input name="name" placeholder="الاسم (اختياري)" aria-label="الاسم" className="min-h-12 rounded-xl border-2 bg-background px-3" />
        <button className="min-h-12 rounded-xl bg-primary px-6 font-bold text-primary-foreground">إضافة مشغّل</button>
      </form>
      <ul className="divide-y rounded-2xl border bg-background">
        {rows.map((r) => (
          <li key={r.user_id} className="flex flex-wrap items-center gap-3 p-4"><b>{r.display_name ?? "بدون اسم"}</b><span dir="ltr" className="text-sm">{r.email}</span><span className="text-xs text-muted-foreground">منذ {fmt(r.created_at)}</span>
            <form action={remove.bind(null, r.user_id)} className="ms-auto"><button className="min-h-11 rounded-xl border-2 px-4 font-semibold active:bg-muted">إزالة</button></form></li>))}
        {!rows.length && <li className="p-4 text-center text-muted-foreground">لا يوجد مشغّلون بعد.</li>}
      </ul>
    </main></>
  );
}
