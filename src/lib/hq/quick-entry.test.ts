import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { prepareQuickEntry, type QuickEntry } from "./quick-entry";
import { pnl } from "./calc";
describe("HQ1 quick entry",()=>{
  const state=createSeed();
  const input:QuickEntry={date:"2026-12-11",target:"general",type:"expense",amount:"12.34",description:"Hosting",accountId:state.accounts[0]!.id,fxRate:"300"};
  it("records USD in cents with explicit historical FX",()=>{
    const result=prepareQuickEntry({...state,reportingCurrency:"LKR"},input);
    expect(result).toMatchObject({amountMinor:1234,currency:"USD",fxRate:300,status:"paid",businessUnitId:"bu-company"});
    expect(pnl([{...result,id:"test",createdAt:"2026-12-11",reportingAmountMinor:370200}]).expenses).toBe(370200);
  });
  it("links existing product and Studio records",()=>{
    expect(prepareQuickEntry(state,{...input,target:"product:"+state.products[0]!.id}).productId).toBe(state.products[0]!.id);
    expect(prepareQuickEntry(state,{...input,target:"studio:"+state.projects[0]!.id}).projectId).toBe(state.projects[0]!.id);
  });
  it("rejects missing conversion, invalid amounts, dates and references",()=>{
    for(const patch of [{fxRate:""},{amount:"-1"},{date:"2026-02-30"},{accountId:"missing"},{target:"product:missing"},{description:" "}]) expect(()=>prepareQuickEntry({...state,reportingCurrency:"LKR"},{...input,...patch})).toThrow();
  });
  it("does not require FX when the reporting ledger is USD",()=>{
    expect(prepareQuickEntry({...state,reportingCurrency:"USD"},{...input,fxRate:""}).fxRate).toBe(1);
  });
});
