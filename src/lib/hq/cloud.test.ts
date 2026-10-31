import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./cloud";
import { pnl, activeUsers, cashBalance } from "./calc";

describe("Phase 1 cloud workspace is isolated from fictional demo", () => {
  const state=createEmptyWorkspace();

  it("starts without sample transactions, products, projects, users or valuations",()=>{
    expect(state.transactions).toHaveLength(0);
    expect(state.products).toHaveLength(0);
    expect(state.projects).toHaveLength(0);
    expect(state.metrics).toHaveLength(0);
    expect(state.valuations).toHaveLength(0);
    expect(state.tasks).toHaveLength(0);
    expect(state.activity).toHaveLength(0);
    expect(state.rates).toHaveLength(0);
  });

  it("shows zero revenue and zero activity until actual entries are made",()=>{
    expect(pnl(state.transactions).revenue).toBe(0);
    expect(pnl(state.transactions).profit).toBe(0);
    expect(cashBalance(state)).toBe(0);
    expect(activeUsers(state)).toBe(0);
  });

  it("keeps safe structure and default editable dictionaries",()=>{
    expect(state.reportingCurrency).toBe("LKR");
    expect(state.currencies.some(c=>c.code==="USD")).toBe(true);
    expect(state.businessUnits.some(b=>b.kind==="studio")).toBe(true);
    expect(state.categories.length).toBeGreaterThan(0);
    expect(state.accounts).toHaveLength(1);
    expect(state.accounts[0]?.openingBalanceMinor).toBe(0);
  });
});
