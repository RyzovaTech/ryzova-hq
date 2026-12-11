import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { applySheetBatch, blankSheetRow, toSheetRow } from "./daily-sheet";
import { accountBalance, cashBalance, pnl, timeSeries, userSeries } from "./calc";
import { financialAllocation, monthlyReport, periodFinancials, valuationEvidence } from "./financial-intelligence";
import type { DateRange, HQState, Transaction } from "./types";
const range:DateRange={preset:"custom",from:"2026-12-02",to:"2026-12-08"};
const now="2026-12-08T12:00:00Z";
const seed=():HQState=>({...createSeed(),reportingCurrency:"USD",transactions:[],accounts:createSeed().accounts.map(a=>({...a,openingBalanceMinor:0})),ui:{...createSeed().ui,dateRange:range}});
const entry=(s:HQState,id:string,date:string,type:"income"|"expense",amount:string,target="general")=>{
  const row=blankSheetRow(id,date,s.accounts[0]!.id,"");
  return {...row,entry:{...row.entry,type,amount,description:id,target}};
};
describe("HQ4 financial intelligence",()=>{
  it("reconciles sheet, portfolio, period reports, weekly chart and cash bridge",()=>{
    const s=seed(),p=s.products[0]!,c=s.projects[0]!;
    const batch=applySheetBatch(s,[entry(s,"a","2026-12-02","income","20","product:"+p.id),entry(s,"b","2026-12-08","expense","5","studio:"+c.id),entry(s,"c","2026-12-07","expense","2")],now);
    const next={...s,transactions:batch.transactions};
    const f=periodFinancials(next);
    expect(f.totals).toMatchObject({revenue:2000,expenses:700,profit:1300});
    expect(f.openingCash+f.cashMovement).toBe(f.closingCash);
    expect(financialAllocation(next).reduce((n,a)=>n+a.totals.profit,0)).toBe(1300);
    expect(timeSeries(next.transactions,range,"week").reduce((n,b)=>n+b.profit,0)).toBe(1300);
    expect(monthlyReport(next,2026)[11]?.profit).toBe(1300);
    expect(valuationEvidence(next,range.to).totals.profit).toBe(1300);
  });
  it("updates evidence on cancellation without mutating valuation snapshots",()=>{
    const s=seed();const tx=applySheetBatch(s,[entry(s,"a","2026-12-07","income","20")],now).changed[0]!;
    const next={...s,transactions:[tx]};
    const cancelled=applySheetBatch(next,[{...toSheetRow(tx),cancel:true}],now);
    const after={...next,transactions:cancelled.transactions};
    expect(valuationEvidence(after,range.to).totals.revenue).toBe(0);
    expect(after.valuations).toBe(s.valuations);
  });
  it("allocates unresolved and negative revenue without losing or counting records twice",()=>{
    const s=seed(),p=s.products[0]!;
    const tx=applySheetBatch(s,[entry(s,"a","2026-12-07","income","20")],now).changed[0]!;
    const rows:Transaction[]=[{...tx,id:"a",productId:p.id},{...tx,id:"b",type:"refund",productId:"missing"},{...tx,id:"c",type:"expense",productId:p.id,projectId:s.projects[0]!.id}];
    const next={...s,transactions:rows};
    const a=financialAllocation(next);
    expect(a.find(x=>x.kind==="unlinked")?.totals).toMatchObject({revenue:-2000,expenses:2000});
    expect(a.reduce((n,x)=>n+x.totals.profit,0)).toBe(pnl(rows).profit);
  });
  it("aligns account and company cutoff dates",()=>{
    const s=seed();const rows=applySheetBatch(s,[entry(s,"a","2026-12-07","income","20"),entry(s,"b","2026-12-09","income","40")],now).transactions;
    const next={...s,transactions:rows};
    expect(accountBalance(next,s.accounts[0]!.id,range.to)).toBe(2000);
    expect(cashBalance(next,range.to)).toBe(2000);
  });
  it("uses latest monthly snapshot per product rather than adding repeated stock counts",()=>{
    const s=seed(),p=s.products[0]!;
    const base={id:"a",productId:p.id,date:"2026-12-01",period:"monthly" as const,totalUsers:10,mau:10,newRegistrations:1,paidUsers:0,freeUsers:10,source:"manual" as const};
    const next={...s,metrics:[base,{...base,id:"b",date:"2026-12-08",mau:15}]};
    expect(userSeries(next,"mau")[0]?.["total"]).toBe(15);
  });
});
