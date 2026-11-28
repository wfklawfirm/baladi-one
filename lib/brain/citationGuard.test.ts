import { describe, it, expect } from "vitest";
import { verifyAnswerLinks, belongsToTopic, capConfidence, splitUsedSources, lawFamily } from "./citationGuard";
const REG = [
  { title: "قانون الإجراءات الضريبية قانون رقم 44 - 11 تشرين الثاني 2008", url: "https://www.ppa.gov.lb/ar/pages/details/97" },
  { title: "قانون الشراء العام في لبنان رقم 244 تاريخ 19 تموز 2021 (مع تعديلاته 2024)", url: "https://www.ppa.gov.lb/ar/pages/details/11" },
];
describe("citation integrity", () => {
  it("fails when the tax-law link is attached to the public-procurement law (the P0 case)", () => {
    const a = "يجيز قانون الشراء العام الاتفاق الرضائي (المصدر: https://www.ppa.gov.lb/ar/pages/details/97).";
    const r = verifyAnswerLinks(a, REG);
    expect(r.issues).toHaveLength(1); expect(r.issues[0].reason).toBe("family_mismatch");
    expect(r.answer).not.toContain("details/97");
  });
  it("keeps a link that matches its law", () => {
    const a = "المادة 46 من قانون الشراء العام: https://www.ppa.gov.lb/ar/pages/details/11";
    const r = verifyAnswerLinks(a, REG);
    expect(r.issues).toHaveLength(0); expect(r.answer).toContain("details/11");
  });
  it("removes links that are not in the registry (model-invented)", () => {
    const r = verifyAnswerLinks("انظر https://www.ppa.gov.lb/ar/pages/details/9999.", REG);
    expect(r.issues[0].reason).toBe("unknown_url"); expect(r.answer).not.toContain("9999");
  });
  it("tax law is not procurement authority; procurement/municipal/accounting are", () => {
    expect(belongsToTopic(REG[0].title, "procurement")).toBe(false);
    expect(belongsToTopic(REG[1].title, "procurement")).toBe(true);
    expect(belongsToTopic("مذكرة رقم 1/2025", "procurement")).toBe(true);
    expect(lawFamily("قانون العقوبات")).toBe("penal");
  });
});
describe("confidence cap", () => {
  it("no primary basis → insufficient evidence, never high", () => expect(capConfidence("high", { primaryFound: false, uncoveredIssues: 0, linkIssues: 0 }).level).toBe("insufficient"));
  it("a mismatched link lowers high to medium", () => expect(capConfidence("high", { primaryFound: true, uncoveredIssues: 0, linkIssues: 1 }).level).toBe("medium"));
  it("uncovered issues lower high; refusal is insufficient", () => {
    expect(capConfidence("high", { primaryFound: true, uncoveredIssues: 2, linkIssues: 0 }).level).toBe("medium");
    expect(capConfidence("high", { primaryFound: true, uncoveredIssues: 0, linkIssues: 0, actualAnswer: false }).level).toBe("insufficient");
  });
  it("clean evidence keeps the level", () => expect(capConfidence("high", { primaryFound: true, uncoveredIssues: 0, linkIssues: 0 }).level).toBe("high"));
});
describe("public sources = used sources only", () => {
  const cites = [
    { title: "قانون الشراء العام رقم 244 — المادة 46 (شروط الاتفاق الرضائي)" },
    { title: "قانون الإجراءات الضريبية رقم 44 — المادة 12" },
    { title: "قانون العقوبات — المادة 12" },
  ];
  it("keeps the cited article and drops unrelated retrieved laws", () => {
    const { used, unused } = splitUsedSources(cites, "وفق المادة 46 من قانون الشراء العام يجوز الاتفاق الرضائي عند الطوارئ.");
    expect(used.map((c) => c.title)).toEqual([cites[0].title]); expect(unused).toHaveLength(2);
  });
  it("a memo is kept when its number and year are cited", () => {
    const m = [{ title: "مذكرة رقم 1 /ه.ش.ع/ 2025 موجهة الى كافة الجهات" }];
    expect(splitUsedSources(m, "تنص مذكرة هيئة الشراء 1/2025 على النشر").used).toHaveLength(1);
    expect(splitUsedSources(m, "لا علاقة").used).toHaveLength(0);
  });
});
