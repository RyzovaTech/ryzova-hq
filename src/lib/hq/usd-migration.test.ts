import { describe,expect,it } from "vitest";
import { createSeed,createLegacySeed,SAMPLE_USD_LKR } from "./seed";
import { restateToUSD } from "./usd-migration";
import { currentRate,pnl } from "./calc";
import { prepareQuickEntry } from "./quick-entry";
import { csvToTransactions } from "./csv";
import { convertMinor,formatMoney } from "./money";
describe("HQ7 USD-first ledger",()=>{
 it("new demo defaults to USD and daily entries need no FX",()=>{
  const s=createSeed("2026-12-11");
  expect(s.reportingCurrency).toBe("USD");expect(s.ui.displayCurrency).toBe("USD");
  expect(prepareQuickEntry(s,{date:"2026-12-11",target:"general",type:"expense",amount:"12.34",description:"hosting",accountId:s.accounts[0]!.id,fxRate:""})).toMatchObject({currency:"USD",amountMinor:1234,fxRate:1});
 });
 it("restates original amounts without mutating legacy records",()=>{
  const old=createLegacySeed("2026-12-11");const snapshot=JSON.stringify(old);
  const s=restateToUSD(old,300);
  expect(JSON.stringify(old)).toBe(snapshot);
  for(const t of old.transactions){
   const next=s.transactions.find(x=>x.id===t.id)!;
   expect(next.amountMinor).toBe(t.amountMinor);expect(next.currency).toBe(t.currency);
   expect(next.reportingAmountMinor).toBe(convertMinor(t.amountMinor,t.currency==="USD"?1:1/300));
   expect(next.status).toBe(t.status);
  }
  expect(s.products).toEqual(old.products);
  expect(s.accounts[4]?.openingBalanceMinor).toBe(convertMinor(old.accounts[4]!.openingBalanceMinor,1/300));
  expect(s.budgets[0]?.monthlyLimitMinor).toBe(convertMinor(old.budgets[0]!.monthlyLimitMinor,1/300));
  expect(s.valuations.find(v=>v.scenario)?.scenario?.annualRevenueMinor).toBe(convertMinor(old.valuations.find(v=>v.scenario)!.scenario!.annualRevenueMinor,1/300));
  expect(restateToUSD(s,300)).toBe(s);
  expect(()=>restateToUSD(old,0)).toThrow();
 });
 it("rate changes do not alter stored USD totals",()=>{
  const s=createSeed();const totals=pnl(s.transactions);
  const next={...s,rates:s.rates.map(r=>({...r,rate:400}))};
  expect(pnl(next.transactions)).toEqual(totals);
 });
 it("missing or invalid FX never becomes 1:1",()=>{
  const s={...createSeed(),rates:[]};
  expect(currentRate(s,"USD","USD")).toBe(1);
  expect(currentRate(s,"USD","LKR")).toBeNaN();
  expect(formatMoney(NaN,"USD")).toContain("Unavailable");
  const withRate=createSeed();
  expect(currentRate(withRate,"LKR","USD")).toBeCloseTo(1/SAMPLE_USD_LKR);
 });
 it("foreign CSV entries require an explicit rate, even if a default exists",()=>{
  const s=createSeed();
  const csv="date,type,description,amount,currency,fx_rate\n2026-12-11,expense,Hosting,3000,LKR,";
  expect(csvToTransactions(s,csv,()=>1/300).errors).toHaveLength(1);
  expect(csvToTransactions(s,csv+"0.0033333333333333335",()=>1).valid[0]?.reportingAmountMinor).toBe(1000);
 });
});
