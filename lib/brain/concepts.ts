import cfg from "@/data/legal_concepts.json";
// General concept extraction: everyday wording → legal concepts → (instrument, article) routes + one independent search phrase per issue.
// Data-driven (data/legal_concepts.json): no question-specific answers, no legal values. Routes only decide WHAT TO FETCH; the answer still comes from the fetched texts.
export type Route = { law: string; article: number };
export type LegalConcept = { id: string; issue: string; match: string; routes: Route[]; search: string };
const nz = (t: string) => t.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ً-ْـ]/g, "");
const CONCEPTS = (cfg.concepts as LegalConcept[]).map((c) => ({ c, re: new RegExp(c.match) }));
export const conceptRoutes: Route[] = CONCEPTS.flatMap(({ c }) => c.routes);
export const detectLegalConcepts = (q: string): LegalConcept[] => { const t = nz(q); return CONCEPTS.filter((x) => x.re.test(t)).map((x) => x.c); };
/** Articles to fetch by id (de-duplicated, concept order kept). */
export function conceptRefs(q: string): Route[] {
  const seen = new Set<string>(), out: Route[] = [];
  for (const c of detectLegalConcepts(q)) for (const r of c.routes) { const k = `${r.law}:${r.article}`; if (!seen.has(k)) { seen.add(k); out.push(r); } }
  return out;
}
/** One independent retrieval phrase per detected issue (multi-issue retrieval: a compound question is never searched as one blob). */
export const issueSearches = (q: string): { id: string; issue: string; phrase: string }[] => detectLegalConcepts(q).map((c) => ({ id: c.id, issue: c.issue, phrase: c.search }));
