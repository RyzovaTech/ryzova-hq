import {describe,expect,it,vi} from "vitest";
import {createEmptyWorkspace} from "./empty-workspace";
import {validateWorkspace,CoreWorkspaceRepository} from "./core-repository";
import {prepareQuickEntry} from "./quick-entry";
import {pnl,cashBalance} from "./calc";
describe("HQ9 clean private initialization",()=>{
 it("contains no fictional operational or monetary records",()=>{
  const s=createEmptyWorkspace("2026-12-11");
  expect(validateWorkspace(s)).toBe(s);
  expect(s.reportingCurrency).toBe("USD");
  for(const key of ["transactions","products","projects","metrics","valuations","rates","recurring","budgets","tasks","activity","invites"] as const)expect(s[key]).toEqual([]);
  expect(pnl(s.transactions).profit).toBe(0);
  expect(cashBalance(s,"2026-12-11")).toBe(0);
  expect(prepareQuickEntry(s,{date:"2026-12-11",target:"general",type:"expense",amount:"1.25",description:"Test",accountId:"acc-usd",fxRate:""})).toMatchObject({amountMinor:125,fxRate:1});
 });
 it("distinguishes an empty response from a denied request and never auto-initializes",async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("[]",{status:200})).mockResolvedValueOnce(new Response("{}",{status:403}));
  const repo=new CoreWorkspaceRepository("https://example.supabase.co","sb_publishable_test",async()=>"token",fetcher);
  expect(await repo.loadOptional()).toBeNull();
  await expect(repo.loadOptional()).rejects.toThrow("403");
  expect(fetcher).toHaveBeenCalledTimes(2);
  for(const call of fetcher.mock.calls)expect(call[1]?.method).toBe("GET");
 });
});
