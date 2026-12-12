import { describe, expect, it, vi } from "vitest";
import { CoreWorkspaceRepository, WorkspaceConflict, validateWorkspace } from "./core-repository";
import { createSeed } from "./seed";

const url="https://example.supabase.co";
const key="sb_publishable_test";
const payload={...createSeed(),transactions:[]};
const record=(revision:number)=>({id:1,revision,payload,updated_at:"2026-12-11T12:00:00Z",updated_by:null});
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
describe("HQ5 Core persistence adapter",()=>{
  it("uses authenticated isolated schema requests and decodes the workspace",async()=>{
    const mock=vi.fn<typeof fetch>().mockResolvedValue(reply([record(2)]));
    const repo=new CoreWorkspaceRepository(url,key,async()=>"user-token",mock);
    expect((await repo.load()).revision).toBe(2);
    expect(mock).toHaveBeenCalledWith(url+"/rest/v1/workspace?id=eq.1&select=*",expect.objectContaining({method:"GET",headers:expect.objectContaining({Authorization:"Bearer user-token","Accept-Profile":"hq",apikey:key}),cache:"no-store",redirect:"error"}));
  });
  it("does not fall back to demo or send a request without an authenticated session",async()=>{
    const mock=vi.fn<typeof fetch>().mockResolvedValue(reply([]));
    await expect(new CoreWorkspaceRepository(url,key,async()=>null,mock).load()).rejects.toThrow("Sign in");
    expect(mock).not.toHaveBeenCalled();
    await expect(new CoreWorkspaceRepository(url,key,async()=>"token",mock).load()).rejects.toThrow("No demo fallback");
  });
  it("saves with a compare-and-swap revision rather than blind overwrite",async()=>{
    const mock=vi.fn<typeof fetch>().mockResolvedValue(reply([record(3)]));
    const repo=new CoreWorkspaceRepository(url,key,async()=>"token",mock);
    expect((await repo.save(2,payload)).revision).toBe(3);
    expect(mock).toHaveBeenCalledWith(url+"/rest/v1/workspace?id=eq.1&revision=eq.2&select=*",expect.objectContaining({method:"PATCH",body:JSON.stringify({revision:3,payload})}));
    mock.mockResolvedValue(reply([]));
    await expect(repo.save(2,payload)).rejects.toBeInstanceOf(WorkspaceConflict);
  });
  it("explicitly initializes only and rejects malformed payloads",async()=>{
    const mock=vi.fn<typeof fetch>().mockResolvedValue(reply([record(0)],201));
    const repo=new CoreWorkspaceRepository(url,key,async()=>"token",mock);
    expect((await repo.initialize(payload)).revision).toBe(0);
    expect(()=>validateWorkspace({...payload,products:null})).toThrow();
    expect(()=>validateWorkspace({...payload,transactions:[{id:"bad",amountMinor:-1}]})).toThrow();
    expect(()=>new CoreWorkspaceRepository(url,"sb_secret_test",async()=>null,mock)).toThrow();
  });
});

describe("Studio receipt feed",()=>{
 const id="00000000-0000-4000-8000-000000000001";
 const event={source_id:"studio:receipt:"+id,amount_cents:12500,occurred_at:"2026-12-12T10:00:00.000Z",event_type:"income",order_id:id};
 it("requires reader membership and fetches a complete bounded read-only batch",async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(reply([{user_id:id}])).mockResolvedValueOnce(new Response(JSON.stringify([event]),{headers:{"Content-Range":"0-0/1"}}));
  const repo=new CoreWorkspaceRepository(url,key,async()=>"token",mock);
  expect(await repo.readStudioReceiptFeed("2026-12-12","2026-12-12")).toEqual([event]);
  expect(mock.mock.calls[0]?.[0]).toContain("/hq_receipt_readers?");
  expect(mock.mock.calls[1]?.[0]).toContain("/hq_receipt_feed?");
  expect(mock.mock.calls[1]?.[1]).toMatchObject({method:"GET",headers:{"Accept-Profile":"studio",Authorization:"Bearer token"}});
 });
 it("denies missing membership and refuses incomplete results",async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(reply([]));
  const repo=new CoreWorkspaceRepository(url,key,async()=>"token",mock);
  await expect(repo.readStudioReceiptFeed("2026-12-12","2026-12-12")).rejects.toThrow("denied");
  expect(mock).toHaveBeenCalledTimes(1);
  mock.mockResolvedValueOnce(reply([{user_id:id}])).mockResolvedValueOnce(new Response(JSON.stringify([event]),{headers:{"Content-Range":"0-0/501"}}));
  await expect(repo.readStudioReceiptFeed("2026-12-12","2026-12-12")).rejects.toThrow("Incomplete");
 });
});

describe("Studio operator bridge",()=>{
 it("requires an authorized session and uses only fixed Studio RPC endpoints",async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValue(reply({requests:[],orders:[],invoices:[],previews:[],receipts:[]}));
  await expect(new CoreWorkspaceRepository(url,key,async()=>null,mock).readStudioOperatorSnapshot()).rejects.toThrow("Authorized");
  expect(mock).not.toHaveBeenCalled();
  const repo=new CoreWorkspaceRepository(url,key,async()=>"token",mock);
  expect((await repo.readStudioOperatorSnapshot()).orders).toEqual([]);
  expect(mock).toHaveBeenCalledWith(url+"/rest/v1/rpc/hq_operator_snapshot",expect.objectContaining({method:"POST",headers:expect.objectContaining({"Content-Profile":"studio",Authorization:"Bearer token"})}));
 });
 it("keeps the command id stable and refuses malformed success",async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValueOnce(reply({qa_recorded:true})).mockResolvedValueOnce(reply({unexpected:true}));
  const repo=new CoreWorkspaceRepository(url,key,async()=>"token",mock);
  const command={requestId:"00000000-0000-4000-8000-000000000001",action:"qa" as const,payload:{order_id:"test",evidence:"synthetic test evidence"}};
  expect(await repo.executeStudioCommand(command)).toEqual({qa_recorded:true});
  expect(mock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({p_request_id:command.requestId,p_action:"qa",p_payload:command.payload}));
  await expect(repo.executeStudioCommand(command)).rejects.toThrow("not confirmed");
 });
});
