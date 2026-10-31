import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { accountBalance, cashBalance, pnl, rateForDate } from "./calc";
import { financeReviewTotals, monthComparison, monthlyReview, reviewPeriod } from "./finance-reports";
import type { Transaction } from "./types";

describe("Finance Phase 2 reporting and historical FX",()=>{
  const s=()=>createSeed("2026-10-31");
  it("shows exactly 12 months of ordered, nonduplicated history",()=>{
    const months=monthlyReview(s(),"2026-10",12);
    expect(months).toHaveLength(12);
    expect(months[0]?.from).toBe("2025-11-01");
    expect(months[11]?.to).toBe("2026-10-31");
    expect(new Set(months.map(x=>x.from)).size).toBe(12);
  });
  it("compares October with September and October of the previous year",()=>{
    const state=s(),v=monthComparison(state,"2026-10");
    expect(v.current.from).toBe("2026-10-01");
    expect(v.previous.from).toBe("2026-09-01");
    expect(v.lastYear.from).toBe("2025-10-01");
    expect(v.current.revenue).toBe(pnl(state.transactions.filter(t=>t.date.startsWith("2026-10"))).revenue);
  });
  it("separates profit from actual paid cash movements",()=>{
    const state=s(),report=reviewPeriod(state,{from:"2026-10-01",to:"2026-10-31"},"Oct 26");
    const rows=state.transactions.filter(t=>t.date.startsWith("2026-10") && t.status!=="cancelled");
    const expected=rows.filter(t=>t.status==="paid").reduce((a,t)=>{
      switch(t.type){
        case "income":case "founder_contribution":return a+t.reportingAmountMinor;
        case "expense":case "refund":case "founder_withdrawal":return a-t.reportingAmountMinor;
        case "adjustment":return a+(t.direction==="out"?-t.reportingAmountMinor:t.reportingAmountMinor);
        default:return a;
      }
    },0);
    expect(report.netCash).toBe(expected);
    expect(report.netCash).toBe(report.cashIn-report.cashOut);
  });
  it("reconciles all accounts with company ledger as of a historical date",()=>{
    const state=s(),asOf="2026-09-30";
    const result=financeReviewTotals(state,asOf);
    expect(result.reconciled).toBe(true);
    expect(result.fromAccounts).toBe(cashBalance(state,asOf));
    for(const a of result.accounts)expect(a.balanceMinor).toBe(accountBalance(state,a.id,asOf));
  });
  it("excludes future-dated paid transactions from present and historical account balances",()=>{
    const state=s(),acc=state.accounts[0]!;
    const before=accountBalance(state,acc.id,"2026-10-31");
    const future:Transaction={
      id:"future",date:"2026-12-01",type:"income",amountMinor:55000,currency:"LKR",fxRate:1,reportingAmountMinor:55000,
      businessUnitId:"bu-company",paymentMethod:"cash",accountId:acc.id,description:"Future demo",status:"paid",tags:[],createdAt:"2026-10-01T00:00:00Z",
    };
    const updated={...state,transactions:[...state.transactions,future]};
    expect(accountBalance(updated,acc.id,"2026-10-31")).toBe(before);
    expect(accountBalance(updated,acc.id,"2026-12-31")).toBe(accountBalance(state,acc.id,"2026-12-31")+55000);
  });
  it("chooses historical rates without peeking at future samples",()=>{
    const state=s();
    state.rates=[
      {id:"r1",base:"USD",quote:"LKR",rate:295,rateDate:"2026-01-12",source:"manual"},
      {id:"r2",base:"USD",quote:"LKR",rate:310,rateDate:"2026-04-01",source:"manual"},
    ];
    expect(rateForDate(state,"USD","LKR","2026-02-01")).toBe(295);
    expect(rateForDate(state,"LKR","USD","2026-02-01")).toBeCloseTo(1/295,10);
    expect(rateForDate(state,"USD","LKR","2025-12-25")).toBeNull();
    expect(rateForDate(state,"USD","USD","2025-12-25")).toBe(1);
  });
});
