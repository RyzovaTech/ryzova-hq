import {describe,it,expect} from "vitest";
import {createEmptyWorkspace} from "./empty-workspace";
import {planStudioReceiptImport} from "./studio-receipt-import";
const id="00000000-0000-4000-8000-000000000001",order="00000000-0000-4000-8000-000000000002";
const receipt={source_id:"studio:receipt:"+id,amount_cents:12500,occurred_at:"2026-12-12T10:00:00.000Z",event_type:"income",order_id:order};
const reversal={...receipt,source_id:"studio:reversal:"+id,occurred_at:"2026-12-12T11:00:00.000Z",event_type:"reversal"};
function state(){const s=createEmptyWorkspace();s.accounts.push({id:"bank",name:"USD bank",currency:"USD",type:"bank",openingBalanceMinor:0});return s;}
describe("Studio receipt reconciliation",()=>{
 it("maps one receipt and reversal to distinct integer-cent ledger records without altering source state",()=>{
  const s=state();const p=planStudioReceiptImport(s,JSON.stringify([reversal,receipt]),"bank");
  expect(p.additions.map(t=>t.type)).toEqual(["income","refund"]);expect(p.incomeMinor).toBe(12500);expect(p.refundMinor).toBe(12500);expect(s.transactions).toEqual([]);
 });
 it("deduplicates exact replay and rejects conflicting existing amounts",()=>{
  const s=state();s.transactions=planStudioReceiptImport(s,JSON.stringify([receipt]),"bank").additions;
  expect(planStudioReceiptImport(s,JSON.stringify([receipt]),"bank")).toMatchObject({additions:[],replayed:1});
  expect(()=>planStudioReceiptImport(s,JSON.stringify([{...receipt,amount_cents:1}]),"bank")).toThrow(/Conflicting/);
 });
 it("rejects orphan reversal, bad currency/account, invalid timestamps and unknown fields",()=>{
  const s=state();
  expect(()=>planStudioReceiptImport(s,JSON.stringify([reversal]),"bank")).toThrow(/matching/);
  expect(()=>planStudioReceiptImport(s,JSON.stringify([receipt]),"acc-usd")).toThrow(/bank account/);
  for(const e of [{...receipt,amount_cents:-1},{...receipt,occurred_at:"2026-02-31T10:00:00.000Z"},{...receipt,verified:true}])expect(()=>planStudioReceiptImport(s,JSON.stringify([e]),"bank")).toThrow();
 });
 it("rejects manual reference collisions and does not partially stage a batch",()=>{
  const s=state();const tx=planStudioReceiptImport(s,JSON.stringify([receipt]),"bank").additions[0]!;
  s.transactions=[{...tx,id:"manual"}];
  expect(()=>planStudioReceiptImport(s,JSON.stringify([receipt,reversal]),"bank")).toThrow(/manual reference/);
  expect(s.transactions).toHaveLength(1);
 });
});
