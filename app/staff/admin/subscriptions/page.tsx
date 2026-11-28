import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/supabase-server";
import StaffHeader from "@/components/StaffHeader";
import { SUB_ERR, SUB_STATE, SUB_STATUS, parseDate, parseQuotaK, pct, subErr } from "@/lib/subscription";

export const dynamic = "force-dynamic";
export const metadata = { title: "اشتراكات البلديات — BALADI ONE", referrer: "no-referrer" as const, robots: { index: false } };
type Row = { id: string; slug: string; name_ar: string; is_demo: boolean; status: string; sub_start: string | null; sub_end: string | null; token_quota: number | null; note: string | null; used_tokens: number; calls: number; staff_count: number; created_at: string; state: string };
const BACK = "/staff/admin/subscriptions";
const nf = new Intl.NumberFormat("ar-LB", { numberingSystem: "latn" });
const field = "min-h-12 w-full rounded-xl border-2 bg-background px-3";
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function create(fd: FormData) {
  "use server";
  const { sb } = await requireStaff();
  const start = parseDate(s(fd, "start")), end = parseDate(s(fd, "end")), quota = parseQuotaK(s(fd, "quota"));
  if (start === undefined || end === undefined || quota === undefined) redirect(`${BACK}?e=bad_input`);
  const { error } = await sb.rpc("op_create_municipality", { p_slug: s(fd, "slug"), p_name_ar: s(fd, "name_ar"), p_name_en: s(fd, "name_en"), p_start: start, p_end: end, p_quota: quota, p_status: s(fd, "status") || "trial" });
  revalidatePath(BACK);
  redirect(error ? `${BACK}?e=${subErr(error.message)}` : `${BACK}?ok=created`);
}
async function update(id: string, fd: FormData) {
  "use server";
  const { sb } = await requireStaff();
  const start = parseDate(s(fd, "start")), end = parseDate(s(fd, "end")), quota = parseQuotaK(s(fd, "quota"));
  if (start === undefined || end === undefined || quota === undefined) redirect(`${BACK}?e=bad_input`);
  const { error } = await sb.rpc("op_set_subscription", { p_muni: id, p_status: s(fd, "status"), p_start: start, p_end: end, p_quota: quota, p_note: s(fd, "note") });
  revalidatePath(BACK);
  redirect(error ? `${BACK}?e=${subErr(error.message)}` : `${BACK}?ok=saved`);
}

/** Owner or operator. The RPCs are the real gate (has_platform_access); the redirect is a courtesy. */
export default async function Subscriptions({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { sb } = await requireStaff();
  const { data: ok } = await sb.rpc("has_platform_access");
  if (ok !== true) redirect("/staff");
  const sp = await searchParams;
  const { data } = await sb.rpc("op_list_subscriptions");
  const rows = (data ?? []) as Row[];
  const bad = rows.filter((r) => !r.is_demo && r.state !== "ok").length;
  return (
    <><StaffHeader back="/staff/admin" backLabel="الإدارة" />
    <main dir="rtl" lang="ar" className="mx-auto max-w-5xl space-y-5 p-4 md:p-8">
      <h1 className="text-2xl font-bold">اشتراكات البلديات</h1>
      <p className="text-sm leading-6 text-muted-foreground">سجّل البلدية الجديدة، وحدّد مدة الاشتراك والحصة الشهرية من المساعد الذكي بآلاف التوكن (يُحسب الاستهلاك الفعلي من ردود النموذج، ويتجدد أول كل شهر بتوقيت بيروت). ترك التاريخ أو الحصة فارغًا يعني بلا حد. عند الانتهاء أو الإيقاف أو استنفاد الحصة يتوقف المساعد فقط، وتبقى باقي وحدات التطبيق تعمل. حسابات التجربة لا تُقيَّد.</p>
      {sp.e && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{SUB_ERR[sp.e] ?? SUB_ERR.failed}</p>}
      {sp.ok && <p role="status" className="rounded-xl bg-accent p-3 text-sm font-semibold text-primary">{sp.ok === "created" ? "سُجّلت البلدية." : "حُفظ الاشتراك."}</p>}
      <div className="flex flex-wrap gap-2 text-sm"><span className="rounded-full bg-accent px-3 py-1 font-bold text-primary">{rows.length} بلدية</span>{bad > 0 && <span className="rounded-full bg-destructive/10 px-3 py-1 font-bold text-destructive">{bad} تحتاج انتباهًا</span>}</div>
      <details className="rounded-2xl border bg-background p-4"><summary className="cursor-pointer text-lg font-bold">تسجيل بلدية جديدة</summary>
        <form action={create} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1"><span className="text-sm font-semibold">اسم البلدية (عربي)</span><input name="name_ar" required className={field} /></label>
          <label className="space-y-1"><span className="text-sm font-semibold">الاسم بالإنكليزية (اختياري)</span><input name="name_en" dir="ltr" className={field} /></label>
          <label className="space-y-1"><span className="text-sm font-semibold">الرمز (لاتيني صغير)</span><input name="slug" required dir="ltr" pattern="[a-z0-9-]{2,60}" placeholder="halba" className={field} /></label>
          <label className="space-y-1"><span className="text-sm font-semibold">الحالة</span><select name="status" defaultValue="trial" className={field}><option value="trial">تجريبي</option><option value="active">مشترك</option><option value="suspended">موقوف</option></select></label>
          <label className="space-y-1"><span className="text-sm font-semibold">بداية الاشتراك</span><input name="start" type="date" className={field} /></label>
          <label className="space-y-1"><span className="text-sm font-semibold">نهاية الاشتراك (فارغ = بلا نهاية)</span><input name="end" type="date" className={field} /></label>
          <label className="space-y-1 sm:col-span-2"><span className="text-sm font-semibold">الحصة الشهرية بآلاف التوكن (فارغ = بلا حد)</span><input name="quota" inputMode="numeric" dir="ltr" placeholder="مثال: 2000" className={field} /></label>
          <button className="min-h-12 rounded-xl bg-primary px-6 font-bold text-primary-foreground sm:col-span-2">تسجيل</button>
        </form></details>
      <ul className="space-y-3">
        {rows.map((r) => { const p = pct(Number(r.used_tokens), r.token_quota); return (
          <li key={r.id} className="space-y-3 rounded-2xl border bg-background p-4">
            <p className="flex flex-wrap items-center gap-2"><b className="text-lg">{r.name_ar}</b><span dir="ltr" className="text-sm text-muted-foreground">{r.slug}</span>
              {r.is_demo && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold">تجربة</span>}
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.state === "ok" ? "bg-accent text-primary" : "bg-destructive/10 text-destructive"}`}>{SUB_STATE[r.state] ?? r.state}</span>
              <span className="text-xs text-muted-foreground">{r.staff_count} حساب</span></p>
            <p className="text-sm">استهلاك هذا الشهر: <b dir="ltr">{nf.format(Number(r.used_tokens))}</b> توكن في {r.calls} سؤال{r.token_quota !== null ? <> من <b dir="ltr">{nf.format(r.token_quota)}</b> ({p}%)</> : " (بلا حد)"}</p>
            {p !== null && <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden><div className={`h-full ${p >= 100 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${p}%` }} /></div>}
            <details className="rounded-xl bg-muted/50 px-3 py-2"><summary className="cursor-pointer font-semibold">تعديل الاشتراك</summary>
              <form action={update.bind(null, r.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="space-y-1"><span className="text-sm font-semibold">الحالة</span><select name="status" defaultValue={r.status} className={field}>{Object.entries(SUB_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="space-y-1"><span className="text-sm font-semibold">الحصة (آلاف التوكن)</span><input name="quota" inputMode="numeric" dir="ltr" defaultValue={r.token_quota !== null ? r.token_quota / 1000 : ""} className={field} /></label>
                <label className="space-y-1"><span className="text-sm font-semibold">البداية</span><input name="start" type="date" defaultValue={r.sub_start ?? ""} className={field} /></label>
                <label className="space-y-1"><span className="text-sm font-semibold">النهاية</span><input name="end" type="date" defaultValue={r.sub_end ?? ""} className={field} /></label>
                <label className="space-y-1 sm:col-span-2"><span className="text-sm font-semibold">ملاحظة داخلية</span><input name="note" maxLength={500} defaultValue={r.note ?? ""} className={field} /></label>
                <button className="min-h-12 rounded-xl bg-primary px-6 font-bold text-primary-foreground sm:col-span-2">حفظ</button>
              </form></details>
          </li>); })}
      </ul>
    </main></>
  );
}
