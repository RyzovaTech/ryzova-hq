import {describe,it,expect,vi} from "vitest";
import {CoreWorkspaceRepository,WorkspaceConflict} from "./core-repository";
import {createEmptyWorkspace} from "./empty-workspace";
import {planStudioReceiptImport} from "./studio-receipt-import";
import {buildStudioCommand,type StudioSnapshot} from "./studio-operator";
const url="https://example.supabase.co",key="sb_publishable_test";
const uuid=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const order=uuid(1),invoice=uuid(2),actor=uuid(3);
const event=(n:number,amount:number,kind:"income"|"reversal",at:string)=>({source_id:"studio:"+(kind==="income"?"receipt":"reversal")+":"+uuid(n),amount_cents:amount,occurred_at:at,event_type:kind,order_id:order});
const rows=[event(11,5000,"income","2026-12-12T10:00:00.000Z"),event(12,7500,"income","2026-12-12T10:01:00.000Z"),event(13,12500,"income","2026-12-12T11:00:00.000Z"),event(13,12500,"reversal","2026-12-12T11:01:00.000Z")];
const response=(v:unknown,headers:Record<string,string>={})=>new Response(JSON.stringify(v),{headers:{"Content-Type":"application/json",...headers}});
function workspace(){
 const s=createEmptyWorkspace();
 s.accounts.push({id:"bank",name:"Qualification USD bank",currency:"USD",type:"bank",openingBalanceMinor:0});
 return s;
}
describe("ST2.8B matching synthetic order-to-ledger contract",()=>{
 it("prepares a partial payment, reads four receipt events and saves only the reviewed batch with CAS",async()=>{
  const s=workspace();
  const snap:StudioSnapshot={requests:[],orders:[{id:order}],invoices:[{id:invoice}],previews:[],receipts:[]};
  const command=buildStudioCommand("receipt",{invoice_id:invoice,amount_cents:"50.00",bank_reference:"synthetic-bank-ref",reconciled:true},snap,uuid(4));
  const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(response({receipt_id:uuid(11)})).mockResolvedValueOnce(response([{user_id:actor}])).mockResolvedValueOnce(response(rows,{"Content-Range":"0-3/4"}));
  const repo=new CoreWorkspaceRepository(url,key,async()=>"synthetic-token",mock);
  expect(await repo.executeStudioCommand(command)).toEqual({receipt_id:uuid(11)});
  const feed=await repo.readStudioReceiptFeed("2026-12-12","2026-12-12");
  const plan=planStudioReceiptImport(s,JSON.stringify(feed),"bank");
  expect(plan).toMatchObject({incomeMinor:25000,refundMinor:12500,replayed:0});
  expect(plan.additions).toHaveLength(4);expect(s.transactions).toHaveLength(0);
  const staged={...s,transactions:plan.additions};
  mock.mockResolvedValueOnce(response([{id:1,revision:8,payload:staged,updated_at:"2026-12-12T12:00:00Z",updated_by:actor}]));
  const saved=await repo.save(7,staged);
  expect(saved.revision).toBe(8);
  expect(mock.mock.calls[3]?.[0]).toContain("revision=eq.7");
  expect(planStudioReceiptImport(saved.payload,JSON.stringify(feed),"bank")).toMatchObject({additions:[],replayed:4});
  mock.mockResolvedValueOnce(response([]));
  await expect(repo.save(7,staged)).rejects.toBeInstanceOf(WorkspaceConflict);
 });
 it("handles reversal arriving in a later date window without duplicating income",()=>{
  const s=workspace();
  s.transactions=planStudioReceiptImport(s,JSON.stringify(rows.slice(0,3)),"bank").additions;
  const reversal=planStudioReceiptImport(s,JSON.stringify(rows.slice(3)),"bank");
  expect(reversal).toMatchObject({incomeMinor:0,refundMinor:12500});
  expect(reversal.additions).toHaveLength(1);
  expect(()=>planStudioReceiptImport(workspace(),JSON.stringify(rows.slice(3)),"bank")).toThrow("matching");
 });
});
