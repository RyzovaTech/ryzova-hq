import { describe, expect, it } from "vitest";
import { cashBalance, pnl, projectFinancials, productFinancials, scenarioEstimate, mrr } from "./calc";
import { convertMinor, parseAmountToMinor, sumMinor } from "./money";
import { createSeed } from "./seed";
import type { Transaction } from "./types";

const base: Omit<Transaction, "id" | "type" | "amountMinor" | "reportingAmountMinor"> = {
  date: "2026-10-01",
  currency: "LKR",
  fxRate: 1,
  businessUnitId: "bu-company",
  paymentMethod: "bank_transfer",
  accountId: "acc-bank",
  description: "t",
  status: "paid",
  tags: [],
  createdAt: "2026-10-01T00:00:00Z",
};
const tx = (p: Partial<Transaction> & { type: Transaction["type"]; amountMinor: number }): Transaction => ({
  ...base,
  id: Math.random().toString(),
  reportingAmountMinor: convertMinor(p.amountMinor, p.fxRate ?? 1),
  ...p,
});

describe("profit & loss rules", () => {
  it("founder contributions and transfers never count as revenue or profit", () => {
    const r = pnl([
      tx({ type: "income", amountMinor: 100_00 }),
      tx({ type: "founder_contribution", amountMinor: 1_000_00 }),
      tx({ type: "transfer", amountMinor: 500_00 }),
      tx({ type: "founder_withdrawal", amountMinor: 200_00 }),
      tx({ type: "adjustment", amountMinor: 50_00, direction: "in" }),
    ]);
    expect(r.revenue).toBe(100_00);
    expect(r.expenses).toBe(0);
    expect(r.profit).toBe(100_00);
  });

  it("refunds reduce revenue and cancelled records are ignored", () => {
    const r = pnl([
      tx({ type: "income", amountMinor: 300_00 }),
      tx({ type: "refund", amountMinor: 50_00 }),
      tx({ type: "income", amountMinor: 999_00, status: "cancelled" }),
      tx({ type: "expense", amountMinor: 120_00 }),
    ]);
    expect(r.revenue).toBe(250_00);
    expect(r.profit).toBe(130_00);
  });

  it("pending income is revenue but not a cash receipt", () => {
    const r = pnl([tx({ type: "income", amountMinor: 400_00, status: "pending" }), tx({ type: "income", amountMinor: 100_00 })]);
    expect(r.revenue).toBe(500_00);
    expect(r.cashReceipts).toBe(100_00);
    expect(r.pendingReceivables).toBe(400_00);
  });
});

describe("currency", () => {
  it("parses typed amounts into exact minor units", () => {
    expect(parseAmountToMinor("1,234.56")).toBe(123456);
    expect(parseAmountToMinor("0.1")).toBe(10);
    expect(parseAmountToMinor("abc")).toBeNull();
  });

  it("sums cents without floating-point drift", () => {
    expect(sumMinor([10, 20, 30])).toBe(60);
    expect(convertMinor(100_00, 299.5)).toBe(29_950_00);
  });

  it("saved conversions keep their historical rate when the display rate changes", () => {
    const s = createSeed("2026-10-31");
    const usd = s.transactions.find((t) => t.currency === "USD")!;
    const before = usd.reportingAmountMinor;
    s.rates[0]!.rate = 400;
    expect(usd.reportingAmountMinor).toBe(before);
    expect(pnl([usd]).revenue + pnl([usd]).expenses).toBe(before);
  });
});

describe("demo data consistency", () => {
  const s = createSeed("2026-10-31");

  it("product financials only count transactions linked to that product, once", () => {
    const total = s.products.reduce((acc, p) => acc + productFinancials(s, p.id).revenue, 0);
    const linked = pnl(s.transactions.filter((t) => t.productId)).revenue;
    expect(total).toBe(linked);
  });

  it("cash balance only moves on paid records", () => {
    const withPending = { ...s, transactions: [...s.transactions, tx({ type: "income", amountMinor: 1_000_000_00, status: "pending", date: "2026-10-30" })] };
    expect(cashBalance(withPending, "2026-10-31")).toBe(cashBalance(s, "2026-10-31"));
  });

  it("project outstanding equals pending + overdue invoices", () => {
    const f = projectFinancials(s, "sp-retail");
    expect(f.outstanding).toBe(convertMinor(325_000_00,1/299.5));
  });

  it("MRR comes from active recurring income only", () => {
    const off = { ...s, recurring: s.recurring.map((r) => ({ ...r, active: false })) };
    expect(mrr(off)).toBe(0);
    expect(mrr(s)).toBeGreaterThan(0);
  });
});

describe("scenario valuation", () => {
  it("applies multiple, margin, growth and risk transparently", () => {
    const r = scenarioEstimate({ annualRevenueMinor: 1_000_000_00, revenueMultiple: 4, profitMarginPct: 20, growthPct: 0, riskDiscountPct: 25 });
    expect(r.base).toBe(4_000_000_00);
    expect(r.value).toBe(3_000_000_00);
  });
});
