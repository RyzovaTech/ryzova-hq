import {afterEach,describe,expect,it,vi} from "vitest";
import {createSeed} from "./seed";
import type {HQState} from "./types";
import {CoreWorkspaceRepository} from "./core-repository";
import {beginPrivateWorkspace,commitPrivateWorkspace,getPrivateStatus,getState,hq,hydrateFromStorage,lockPrivateWorkspace} from "./store";
import {blankSheetRow} from "./daily-sheet";
import {periodFinancials} from "./financial-intelligence";
const payload=():HQState=>({...createSeed("2026-12-11"),transactions:[],activity:[],company:{...createSeed("2026-12-11").company,name:"Private test fixture"}});
const record=(p:HQState=payload(),revision=0)=>({id:1 as const,revision,payload:p,updated_at:"2026-12-11T00:00:00Z",updated_by:null});
const fixture=()=>{
 const repo=new CoreWorkspaceRepository("https://example.supabase.co","sb_publishable_test",async()=>"token");
 const save=vi.spyOn(repo,"save").mockImplementation(async(r,p)=>record(p,r+1));
 beginPrivateWorkspace(repo,record());return {repo,save};
};
afterEach(()=>{lockPrivateWorkspace();localStorage.clear();vi.restoreAllMocks();});
describe("HQ8 private workspace persistence",()=>{
 it("keeps demo storage untouched while project and sheet changes use one confirmed revision",async()=>{
  localStorage.setItem("ryzova-hq-demo-state",JSON.stringify(createSeed()));
  const before=localStorage.getItem("ryzova-hq-demo-state");
  const {save}=fixture();hydrateFromStorage();
  expect(getState().company.name).toBe("Private test fixture");
  const p=getState().products[0]!;
  hq.upsert("products",{...p,name:"Private test project"});
  const row=blankSheetRow("private-test-row","2026-12-11",getState().accounts[0]!.id,"");
  hq.saveDailySheet([{...row,entry:{...row.entry,target:"product:"+p.id,type:"income",amount:"12.34",description:"Test entry"}}]);
  expect(getPrivateStatus()).toBe("dirty");
  expect(getState().transactions[0]?.reportingAmountMinor).toBe(1234);
  expect(save).not.toHaveBeenCalled();
  await commitPrivateWorkspace();
  expect(save).toHaveBeenCalledTimes(1);expect(save.mock.calls[0]?.[0]).toBe(0);
  expect(getPrivateStatus()).toBe("clean");expect(localStorage.getItem("ryzova-hq-demo-state")).toBe(before);
  expect(()=>hq.resetDemo()).toThrow();expect(()=>hq.migrateDemoToUSD(300)).toThrow();
 });
 it("does not claim successful persistence when backend rejects the write",async()=>{
  const {save}=fixture();
  hq.patch({company:{...getState().company,name:"Staged edit"}});
  save.mockRejectedValueOnce(new Error("offline"));
  await expect(commitPrivateWorkspace()).rejects.toThrow("offline");
  expect(getPrivateStatus()).toBe("error");expect(getState().company.name).toBe("Staged edit");
  expect(localStorage.getItem("ryzova-hq-demo-state")).toBeNull();
  await commitPrivateWorkspace();expect(save.mock.calls[1]?.[0]).toBe(0);expect(getPrivateStatus()).toBe("clean");
 });
 it("does not resurrect private data after locking an in-flight save",async()=>{
  const {save}=fixture();hq.patch({company:{...getState().company,name:"Secret test value"}});
  let release!:()=>void;const wait=new Promise<void>(r=>{release=r;});
  save.mockImplementationOnce(async(r,p)=>{await wait;return record(p,r+1);});
  const pending=commitPrivateWorkspace();expect(getPrivateStatus()).toBe("saving");
  expect(()=>hq.patch({reportingCurrency:"LKR"})).toThrow();
  lockPrivateWorkspace();release();await expect(pending).rejects.toThrow("closed");
  expect(getPrivateStatus()).toBe("locked");expect(getState().company.name).not.toBe("Secret test value");
  expect(()=>hq.patch({reportingCurrency:"LKR"})).toThrow();
 });
});
