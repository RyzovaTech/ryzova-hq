import { describe, expect, it, vi } from "vitest";
import { CoreWorkspaceRepository, WorkspaceConflict, validateWorkspace } from "./core-repository";
import { createSeed } from "./seed";

const url="https://example.supabase.co";
const key="sb_publishable_test";
const payload={...createSeed(),transactions:[]};
const record=(revision:number)=>({id:1,revision,payload,updated_at:"2026-12-11T12:00:00Z",updated_by:null});
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
describe("HQ5 Core persistence adapter",()=>{
  it("uses the browser global fetch receiver for workspace requests",async()=>{
    const nativeLike=vi.fn(function(this:unknown,_input:RequestInfo|URL,_init?:RequestInit){
      if(this!==globalThis)throw new TypeError("Illegal invocation");
      return Promise.resolve(reply([record(2)]));
    });
    vi.stubGlobal("fetch",nativeLike);
    try{expect((await new CoreWorkspaceRepository(url,key,async()=>"token").load()).revision).toBe(2);}
    finally{vi.unstubAllGlobals();}
  });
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
