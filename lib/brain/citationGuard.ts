// Citation integrity (P0). A source link must belong to the document it is attached to. Pure functions, no I/O.
// The model never invents links: every link kept in an answer must be in the registry built from database rows, and the law named next to it must be the registry document's own law.
const nz = (t: string) => t.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ً-ْـ]/g, "");
/** Law families: a line naming one family cannot be backed by a document of another family. */
const FAMILIES: { id: string; re: RegExp }[] = [
  { id: "procurement", re: /الشراء\s+العام|قانون\s+الشراء|التلزيم|المناقصات|244\s*\/\s*2021|رقم\s+244/ },
  { id: "tax", re: /الاجراءات\s+الضريبيه|الضريب|الضرائب|44\s*\/\s*2008|الرسم\s+الضريبي/ },
  { id: "municipal", re: /قانون\s+البلديات|المرسوم\s+الاشتراعي\s+(?:رقم\s+)?118|118\s*\/\s*1977/ },
  { id: "accounting", re: /المحاسبه\s+العموميه|5595/ },
  { id: "penal", re: /قانون\s+العقوبات|العقوبات\s+اللبناني/ },
];
export const lawFamily = (text: string): string | null => { const t = nz(text); return FAMILIES.find((f) => f.re.test(t))?.id ?? null; };
export type RegDoc = { title: string; url: string | null };
const URL_RE = /https?:\/\/[^\s)<>\]»"،]+/g;
const trimUrl = (u: string) => u.replace(/[.,;:؛،]+$/, "");
export type LinkIssue = { url: string; reason: "unknown_url" | "family_mismatch"; line: string; doc?: string };

/** Checks every URL in the answer. Unknown URLs and URLs whose document belongs to another law than the one named on the same line are removed. */
export function verifyAnswerLinks(answer: string, registry: RegDoc[]): { answer: string; issues: LinkIssue[] } {
  const byUrl = new Map(registry.filter((d) => d.url).map((d) => [trimUrl(d.url as string), d]));
  const issues: LinkIssue[] = [];
  const lines = answer.split("\n").map((line) => line.replace(URL_RE, (raw) => {
    const url = trimUrl(raw), tail = raw.slice(url.length), doc = byUrl.get(url);
    if (!doc) { issues.push({ url, reason: "unknown_url", line: line.slice(0, 160) }); return "[رابط غير موثَّق أُزيل]" + tail; }
    const fl = lawFamily(line.replace(URL_RE, " ")), fd = lawFamily(doc.title);
    if (fl && fd && fl !== fd) { issues.push({ url, reason: "family_mismatch", line: line.slice(0, 160), doc: doc.title }); return "[رابط لا يطابق القانون المذكور أُزيل]" + tail; }
    return raw;
  }));
  return { answer: lines.join("\n"), issues };
}
/** Retrieved documents whose law family conflicts with the question's topic are not offered to the model as authority (e.g. the tax-procedures law under a procurement question). */
export function belongsToTopic(docTitle: string, topic: "procurement"): boolean {
  const f = lawFamily(docTitle);
  if (topic === "procurement") return !f || f === "procurement" || f === "municipal" || f === "accounting";
  return true;
}

export type Level = "high" | "medium" | "low";
/** Caps the displayed legal confidence. Text-extraction quality, citation validity, evidence strength and approval status are reported separately; any failure here lowers the legal level. */
export function capConfidence(level: Level, f: { primaryFound: boolean; uncoveredIssues: number; linkIssues: number; unresolvedConflict?: boolean; actualAnswer?: boolean }): { level: Level | "insufficient"; reasons: string[] } {
  const reasons: string[] = [];
  if (!f.primaryFound) reasons.push("لم يُعثر على السند القانوني الأساسي");
  if (f.linkIssues > 0) reasons.push("وُجدت إحالة لا تطابق مصدرها");
  if (f.uncoveredIssues > 0) reasons.push("مسائل جوهرية بلا نص مسترجَع");
  if (f.unresolvedConflict) reasons.push("تعارض غير محلول");
  if (f.actualAnswer === false) reasons.push("لا يوجد جواب قانوني فعلي");
  if (!f.primaryFound || f.actualAnswer === false) return { level: "insufficient", reasons };
  if (reasons.length) return { level: level === "high" ? "medium" : level, reasons };
  return { level, reasons };
}

/** Public sources = only those the answer actually relies on (its article number or its title appears in the answer). The rest stay in the owner debug trace. */
export function splitUsedSources<T extends { title: string }>(cites: T[], answer: string): { used: T[]; unused: T[] } {
  const a = nz(answer);
  const used: T[] = [], unused: T[] = [];
  for (const c of cites) {
    const art = nz(c.title).match(/(?:المادة|ماده)\s*(\d{1,3})/)?.[1];
    const name = nz(c.title).replace(/\(.*?\)/g, "").split(/[—–-]/)[0].trim();
    const num = nz(c.title).match(/(?:رقم|قانون)\s+(\d{1,4}(?:\s*\/\s*\d{2,4})?)/)?.[1]?.replace(/\s/g, "");
    const artHit = art ? new RegExp(`(?:المادة|ماده|م\\.?)\\s*${art}(?!\\d)`).test(a) && (!name || a.includes(name.slice(0, 14)) || (num ? a.replace(/\s/g, "").includes(num) : true)) : false;
    const toks = [...new Set(name.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4))].slice(0, 8);
    const overlap = toks.length ? toks.filter((w) => a.includes(w)).length / toks.length : 0;
    const pair = nz(c.title).match(/(\d{1,3})\s*[^\d]{0,12}?\s*(20\d{2})/);
    const pairHit = !!pair && new RegExp(`${pair[1]}\\s*[^\\d]{0,12}?\\s*${pair[2]}`).test(a);
    const titleHit = !art && ((toks.length >= 2 && overlap >= 0.5) || pairHit);
    (artHit || titleHit ? used : unused).push(c);
  }
  return { used, unused };
}
