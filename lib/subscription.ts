// Pure helpers for municipality subscriptions (no I/O). The database enforces the same rules; this only parses form input and labels.
export const SUB_STATE: Record<string, string> = { ok: "فعّال", expired: "منتهي", suspended: "موقوف", quota: "الحصة مستنفدة" };
export const SUB_STATUS: Record<string, string> = { trial: "تجريبي", active: "مشترك", suspended: "موقوف" };
export const SUB_ERR: Record<string, string> = {
  forbidden: "هذه الصفحة للمالك أو المشغّل فقط.", exists: "يوجد بلدية بهذا الرمز.", bad_slug: "الرمز أحرف لاتينية صغيرة وأرقام وشرطة فقط (2 إلى 60).",
  bad_name: "اكتب اسم البلدية بالعربية.", bad_dates: "تاريخ الانتهاء قبل تاريخ البدء.", bad_quota: "الحصة رقم صحيح لا يقل عن صفر.", bad_status: "حالة غير صحيحة.",
  bad_municipality: "لم نجد البلدية.", no_such_user: "لا يوجد حساب بهذا البريد. أنشئ الحساب أولاً.", bad_input: "تحقق من الحقول.", failed: "تعذّر تنفيذ الطلب.",
};
export const subErr = (m?: string | null) => Object.keys(SUB_ERR).find((k) => (m ?? "").includes(k)) ?? "failed";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Empty -> null (no end date / unlimited). Invalid -> undefined (reject). */
export const parseDate = (v: string): string | null | undefined => { const t = v.trim(); if (!t) return null; if (!DATE.test(t) || Number.isNaN(Date.parse(t))) return undefined; return t; };
/** Quota in thousands of tokens (what the operator types). Empty -> null (unlimited). */
export function parseQuotaK(v: string): number | null | undefined {
  const t = v.trim().replace(/[,\s٬]/g, ""); if (!t) return null;
  const n = Number(t.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  return Number.isInteger(n) && n >= 0 && n <= 1_000_000_000 ? n * 1000 : undefined;
}
export const pct = (used: number, quota: number | null) => (quota ? Math.min(100, Math.round((used / quota) * 100)) : null);
