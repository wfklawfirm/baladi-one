import { describe, it, expect } from "vitest";
import { parseDate, parseQuotaK, pct, subErr } from "./subscription";
describe("subscription helpers", () => {
  it("dates", () => { expect(parseDate("")).toBeNull(); expect(parseDate("2027-01-31")).toBe("2027-01-31"); expect(parseDate("31/1/2027")).toBeUndefined(); expect(parseDate("2027-13-45")).toBeUndefined(); });
  it("quota in thousands", () => { expect(parseQuotaK("")).toBeNull(); expect(parseQuotaK("500")).toBe(500000); expect(parseQuotaK("1,000")).toBe(1000000); expect(parseQuotaK("٢٠٠")).toBe(200000); expect(parseQuotaK("-1")).toBeUndefined(); expect(parseQuotaK("1.5")).toBeUndefined(); expect(parseQuotaK("abc")).toBeUndefined(); });
  it("percent", () => { expect(pct(50, 100)).toBe(50); expect(pct(500, 100)).toBe(100); expect(pct(5, null)).toBeNull(); });
  it("error codes", () => { expect(subErr("ERROR: bad_dates")).toBe("bad_dates"); expect(subErr("x")).toBe("failed"); });
});
