import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { accountBalance, budgetUsage, cashBalance, currentRate, pnl } from "./calc";
import { csvToTransactions, toCSV, transactionsToRows } from "./csv";
import type { Transaction } from "./types";

const state = () => createSeed("2026-10-31");

describe("Phase 2 — manual finance workflow", () => {
 it("preserves historical USD/LKR FX on exported and re-imported transactions", () => {
   const s=state();
   const original=s.transactions.find(t=>t.currency==="USD"&&t.type==="income"&&t.status==="paid")!;
   const text=toCSV(transactionsToRows(s,[original]));
   const isolated={...s,transactions:s.transactions.filter(t=>t.id!==original.id)};
   const result=csvToTransactions(isolated,text,c=>currentRate(isolated,c,isolated.reportingCurrency));
   expect(result.errors).toEqual([]);
   expect(result.valid).toHaveLength(1);
   expect(result.valid[0]?.reportingAmountMinor).toBe(original.reportingAmountMinor);
   expect(result.valid[0]?.fxRate).toBe(original.fxRate);
   expect(result.valid[0]?.productId).toBe(original.productId);
   expect(result.valid[0]?.businessUnitId).toBe(original.businessUnitId);
   expect(result.valid[0]?.accountId).toBe(original.accountId);
 });

 it("rejects invalid dates, invalid currency, missing FX, duplicate references and unsafe transfers", () => {
   const s=state();
   const prefix="date,type,description,amount,currency,fx_rate,status,category,reference\n";
   expect(csvToTransactions(s,prefix+"2026-02-31,income,Test,5,LKR,1,paid,,bad-date",()=>1).errors[0]?.message).toMatch(/date/i);
   expect(csvToTransactions(s,prefix+"2026-10-02,income,Test,5,XYZ,1,paid,,bad-currency",()=>1).errors[0]?.message).toMatch(/currency/i);
   expect(csvToTransactions(s,prefix+"2026-10-02,income,Test,5,USD,,paid,,bad-fx",()=>NaN).errors[0]?.message).toMatch(/FX/i);
   const ref=s.transactions.find(t=>t.reference)?.reference;
   expect(csvToTransactions(s,prefix+`2026-10-02,income,Test,5,LKR,1,paid,,${ref}`,()=>1).errors[0]?.message).toMatch(/Duplicate/i);
   expect(csvToTransactions(s,prefix+"2026-10-02,transfer,Test,5,LKR,1,paid,,test-transfer",()=>1).errors[0]?.message).toMatch(/destination/i);
 });

 it("rejects a batch with duplicate references even when neither exists in the ledger", () => {
   const s=state();
   const csv="date,type,amount,currency,reference\n2026-10-01,income,8,LKR,new-id\n2026-10-02,expense,4,LKR,new-id";
   const result=csvToTransactions(s,csv,()=>1);
   expect(result.valid).toHaveLength(1);
   expect(result.errors[0]?.line).toBe(3);
 });

 it("neutralizes spreadsheet formula injection on CSV export", () => {
   const text=toCSV([{description:"=HYPERLINK(\"https://example.com\")",reference:"+SUM(1,1)"}]);
   expect(text).toContain("'=HYPERLINK");
   expect(text).toContain("'+SUM");
 });

 it("owner contributions and transfers do not inflate profit, cash transfers preserve company total", () => {
   const s=state();
   const paid=(props:Partial<Transaction>):Transaction=>({
      id:"extra-"+String(props.type),date:"2026-10-30",type:"transfer",amountMinor:100_00,currency:"LKR",
      fxRate:1,reportingAmountMinor:100_00,businessUnitId:"bu-company",paymentMethod:"bank_transfer",
      accountId:"acc-bank",status:"paid",description:"demo transfer",tags:[],createdAt:"2026-10-30T00:00:00Z",...props,
   });
   const before=cashBalance(s,"2026-10-31");
   const after={...s,transactions:[...s.transactions,paid({type:"transfer",accountId:"acc-bank",toAccountId:"acc-cash"})]};
   expect(cashBalance(after,"2026-10-31")).toBe(before);
   expect(accountBalance(after,"acc-bank")).toBe(accountBalance(s,"acc-bank")-100_00);
   expect(accountBalance(after,"acc-cash")).toBe(accountBalance(s,"acc-cash")+100_00);
   expect(pnl(after.transactions).revenue).toBe(pnl(s.transactions).revenue);
 });

 it("budget spend only includes expenses in the selected month", () => {
   const s=state();
   const month="2026-10";
   for(const b of budgetUsage(s,month)){
     const expected=s.transactions.filter(t=>t.type==="expense"&&t.status!=="cancelled"&&t.categoryId===b.categoryId&&t.date.startsWith(month)).reduce((a,t)=>a+t.reportingAmountMinor,0);
     expect(b.spent).toBe(expected);
   }
 });
 it("rejects malformed quoted fields and unknown entity names", () => {
   const db=state();
   expect(csvToTransactions(db,'date,type,amount\n"2026-10-01,income,20',()=>1).errors[0]?.message).toMatch(/Malformed/i);
   const imported=csvToTransactions(db,'date,type,amount,currency,account\n2026-10-01,expense,20,LKR,Not an actual account',()=>1);
   expect(imported.errors[0]?.message).toMatch(/Unknown named account/i);
 });

 it("keeps linked Studio project, reference, notes and tags during CSV roundtrip",()=>{
   const db=state();
   const original=db.transactions.find(t=>Boolean(t.projectId)&&t.type==="income")!;
   const exported=toCSV(transactionsToRows(db,[original]));
   const without={...db,transactions:db.transactions.filter(t=>t.id!==original.id)};
   const parsed=csvToTransactions(without,exported,()=>1);
   expect(parsed.errors).toEqual([]);
   expect(parsed.valid).toHaveLength(1);
   expect(parsed.valid[0]?.projectId).toBe(original.projectId);
   expect(parsed.valid[0]?.tags).toEqual(original.tags);
   expect(parsed.valid[0]?.notes??"").toBe(original.notes??"");
   expect(parsed.valid[0]?.reference).toBe(original.reference);
 });

});
