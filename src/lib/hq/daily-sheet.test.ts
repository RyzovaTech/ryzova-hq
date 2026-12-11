import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { applySheetBatch, blankSheetRow, canEditSheet, toSheetRow, type SheetRow } from "./daily-sheet";
import { pnl, productFinancials, projectFinancials } from "./calc";
import type { Transaction } from "./types";
const now="2026-12-11T12:00:00Z";
const seed=()=>({...createSeed(),reportingCurrency:"LKR",transactions:[] as Transaction[]});
const row=(id:string,accountId:string,patch:Partial<SheetRow["entry"]>={}):SheetRow=>{
  const r=blankSheetRow(id,"2026-12-11",accountId,"300");
  return {...r,entry:{...r.entry,description:"Hosting",amount:"12.34",...patch}};
};
describe("HQ3 daily sheet",()=>{
  it("commits multiple entries once into the same ledger used by project calculations",()=>{
    const s=seed(), account=s.accounts[0]!.id, product=s.products[0]!, client=s.projects[0]!;
    const batch=applySheetBatch(s,[row("a",account,{target:"product:"+product.id}),row("b",account,{type:"income",amount:"20",target:"studio:"+client.id})],now);
    const next={...s,transactions:batch.transactions};
    expect(s.transactions).toHaveLength(0);
    expect(batch.transactions).toHaveLength(2);
    expect(pnl(next.transactions)).toMatchObject({revenue:600000,expenses:370200,profit:229800});
    expect(productFinancials(next,product.id).expenses).toBe(370200);
    expect(projectFinancials(next,client.id).revenue).toBe(600000);
  });
  it("rejects an entire invalid batch without mutation and ignores empty rows",()=>{
    const s=seed(),a=s.accounts[0]!.id;
    expect(()=>applySheetBatch(s,[row("a",a),row("b",a,{amount:"-5"})],now)).toThrow("Row 2");
    expect(s.transactions).toEqual([]);
    expect(applySheetBatch(s,[blankSheetRow("empty","2026-12-11",a,""),row("a",a)],now).changed).toHaveLength(1);
  });
  it("corrects existing records without duplication and preserves original metadata and FX",()=>{
    const s=seed(),a=s.accounts[0]!.id;
    const original={...applySheetBatch(s,[row("a",a)],now).changed[0]!,tags:["receipt"],reference:"invoice-1",notes:"keep",paymentMethod:"card" as const};
    const next={...s,transactions:[original]};
    const draft=toSheetRow(original);
    const result=applySheetBatch(next,[{...draft,entry:{...draft.entry,amount:"10"}}],now).transactions;
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({id:"a",createdAt:now,fxRate:300,reportingAmountMinor:300000,tags:["receipt"],reference:"invoice-1",notes:"keep",paymentMethod:"card"});
    expect(()=>applySheetBatch({...next,transactions:result},[draft],now)).toThrow("Record changed");
  });
  it("cancels instead of deleting and excludes the entry from profit",()=>{
    const s=seed(),a=s.accounts[0]!.id;
    const original=applySheetBatch(s,[row("a",a)],now).changed[0]!;
    const result=applySheetBatch({...s,transactions:[original]},[{...toSheetRow(original),cancel:true}],now).transactions;
    expect(result).toHaveLength(1);expect(result[0]?.status).toBe("cancelled");expect(pnl(result).expenses).toBe(0);
    expect(canEditSheet({...original,status:"pending"})).toBe(false);
    expect(canEditSheet({...original,recurringId:"rr"})).toBe(false);
    expect(canEditSheet({...original,currency:"LKR"})).toBe(false);
  });
  it("rejects duplicate IDs and replayed new rows",()=>{
    const s=seed(),a=s.accounts[0]!.id,r=row("a",a);
    expect(()=>applySheetBatch(s,[r,r],now)).toThrow("Duplicate");
    const next=applySheetBatch(s,[r],now);
    expect(()=>applySheetBatch({...s,transactions:next.transactions},[r],now)).toThrow("Duplicate");
  });
});
