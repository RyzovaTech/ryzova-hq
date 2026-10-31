import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmptyWorkspace } from "./cloud";
import { enterCloudMode, getState, hq, hydrateFromStorage, isCloudMode, leaveCloudMode, replaceCloudState } from "./store";

afterEach(()=>{if(isCloudMode())leaveCloudMode()});

describe("Phase 6 — browser demo vs private cloud separation",()=>{
 it("does not write protected cloud edits to the fictional demo localStorage key",()=>{
  const key="ryzova-hq-demo-state";
  window.localStorage.setItem(key,"unchanged-demo-marker");
  const changed=vi.fn();
  const empty=createEmptyWorkspace();
  enterCloudMode(empty,changed);
  expect(isCloudMode()).toBe(true);
  expect(getState().clients).toEqual([]);
  expect(getState().transactions).toEqual([]);
  hq.upsert("notes",{id:"n-cloud",title:"Safe cloud-only note",body:"Not a demo record",pinned:false,createdAt:"2026-10-31T10:00:00Z"});
  expect(changed).toHaveBeenCalledTimes(1);
  expect(getState().notes).toHaveLength(1);
  hydrateFromStorage();
  expect(getState().notes).toHaveLength(1);
  expect(window.localStorage.getItem(key)).toBe("unchanged-demo-marker");
  expect(()=>hq.resetDemo()).toThrow(/cloud workspace/);
  window.localStorage.removeItem(key);
 });
 it("refreshes cloud state without triggering an additional write and clears it on logout",()=>{
  const updated=vi.fn(),empty=createEmptyWorkspace();
  enterCloudMode(empty,updated);
  replaceCloudState({...empty,notes:[{id:"n",title:"Synced",body:"Remote only",pinned:false,createdAt:"2026-10-31T10:00:00Z"}]});
  expect(updated).not.toHaveBeenCalled();
  expect(getState().notes).toHaveLength(1);
  leaveCloudMode();
  expect(isCloudMode()).toBe(false);
  expect(getState().notes.some(n=>n.id==="n")).toBe(false);
 });
 it("never allows backend refresh while in demo state",()=>{
  expect(isCloudMode()).toBe(false);
  expect(()=>replaceCloudState(createEmptyWorkspace())).toThrow(/authenticated workspace/);
 });
});
