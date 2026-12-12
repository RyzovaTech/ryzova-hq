import {describe,it,expect} from "vitest";
import {buildStudioCommand,type StudioSnapshot} from "./studio-operator";
const id="00000000-0000-4000-8000-000000000001";
const snapshot:StudioSnapshot={requests:[{id}],orders:[{id}],invoices:[{id}],previews:[],receipts:[]};
describe("Studio command preparation",()=>{
 it("converts approved USD exactly and prevents advance over total",()=>{
  const v={request_id:id,scope:"Synthetic approved project scope",version:"v1",total_cents:"250.25",advance_cents:"125.12",monthly_cents:"0"};
  expect(buildStudioCommand("approve",v,snapshot,id).payload).toMatchObject({total_cents:25025,advance_cents:12512,monthly_cents:0});
  expect(()=>buildStudioCommand("approve",{...v,advance_cents:"300"},snapshot,id)).toThrow();
 });
 it("requires independent settlement confirmation and current invoice",()=>{
  const v={invoice_id:id,amount_cents:"12.34",bank_reference:"synthetic"};
  expect(()=>buildStudioCommand("receipt",v,snapshot,id)).toThrow("required");
  expect(buildStudioCommand("receipt",{...v,reconciled:true},snapshot,id).payload["amount_cents"]).toBe(1234);
 });
});
