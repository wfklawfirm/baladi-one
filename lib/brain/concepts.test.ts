import { describe, it, expect } from "vitest";
import { conceptRefs, detectLegalConcepts, issueSearches, conceptRoutes } from "./concepts";
import { topicRefs } from "./hybrid";
const ids = (q: string) => topicRefs(q).map((r) => `${r.law}:${r.article}`);
const MUST = ["PROC-244:46", "PROC-244:62"];
// P0 regression suite: retrieval is tested separately from citation and from reasoning. Each phrasing must route to the base articles without any keyword specific to one question.
const CASES: [string, string[]][] = [
  ["انهار حائط دعم نتيجة الأمطار وأصبح يشكل خطرًا على السكان. هل يستطيع رئيس البلدية تكليف متعهد مباشرة دون إجراء مناقصة؟ وما الإجراءات والمستندات المطلوبة؟", [...MUST, "MUN-118:74", "MUN-21-2025:3"]],
  ["انهار حائط دعم بسبب الأمطار، ماذا تفعل البلدية؟", MUST],
  ["هل يمكن تكليف متعهد فورًا لإزالة خطر يهدد السكان؟", MUST],
  ["هل الاتفاق الرضائي في حالة الكارثة يحتاج إلى إعلان مسبق؟", MUST],
  ["هل يجب نشر نتائج عقد طارئ؟", ["PROC-244:62"]],
  ["هل يستطيع رئيس البلدية عقد نفقة طارئة بقيمة 800 مليون ليرة؟", ["MUN-21-2025:3", "PROC-244:46"]],
  ["هل تكفي حالة الاستعجال لتجاوز الاعتماد المالي؟", ["PROC-244:46", "MUN-118:74"]],
  ["هل يجوز استخدام الاتفاق الرضائي لإصلاح الضرر ثم تنفيذ أعمال صيانة مستقبلية؟", MUST],
  ["هل يحق لرئيس البلدية أن يكون عضوًا في لجنة التلزيم؟", ["PROC-244:100"]],
];
describe("legal-concept retrieval routes", () => {
  for (const [q, want] of CASES) it(`routes: ${q.slice(0, 50)}`, () => { const got = ids(q); for (const w of want) expect(got, q).toContain(w); });
  it("does not force emergency articles on an unrelated question", () => {
    expect(ids("كيف أسجل طلب رخصة بناء؟")).not.toContain("PROC-244:46");
    expect(ids("ما مواعيد دوام البلدية؟")).toEqual([]);
  });
  it("splits a compound question into independent issue searches", () => {
    const s = issueSearches(CASES[0][0]);
    expect(s.length).toBeGreaterThanOrEqual(3);
    expect(new Set(s.map((x) => x.phrase)).size).toBe(s.length);
  });
  it("routes only to instruments the library holds as ids (identifiers, not legal values)", () => {
    for (const r of conceptRoutes) { expect(r.law).toMatch(/^[A-Z]+-[0-9A-Z-]+$/); expect(Number.isInteger(r.article)).toBe(true); }
    expect(detectLegalConcepts("x")).toEqual([]); expect(conceptRefs("x")).toEqual([]);
  });
});
