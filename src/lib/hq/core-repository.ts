import type { HQState } from "./types";
import {PrivateAssets,validStoredLogo} from "./private-assets";

export type WorkspaceRecord={id:1;revision:number;payload:HQState;updated_at:string;updated_by:string|null};
export type AccessTokenProvider=()=>Promise<string|null>;
export class WorkspaceConflict extends Error {
  constructor(){super("HQ workspace changed. Reload before saving; do not overwrite another account's work.");this.name="WorkspaceConflict";}
}
const arrayKeys=["currencies","rates","businessUnits","categories","accounts","transactions","recurring","budgets","productCategories","products","metrics","valuations","projects","tasks","milestones","goals","notes","links","activity","charts","invites"] as const;
const isObject=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);

/** Transport-boundary checks; full server-side ledger validation is still required before activation. */
export function validateWorkspace(value:unknown):HQState {
  if(!isObject(value)||!Number.isInteger(value["version"])||!["USD","LKR"].includes(String(value["reportingCurrency"]))||!isObject(value["company"])||!isObject(value["ui"])||!isObject(value["notifications"])) throw new Error("Invalid HQ workspace.");
  for(const key of arrayKeys) if(!Array.isArray(value[key])) throw new Error("Invalid workspace collection: "+key);
  for(const key of ["products","projects"] as const)for(const item of value[key] as unknown[]){if(!isObject(item)||!validStoredLogo(item["logoDataUrl"]))throw new Error("Invalid workspace logo.");}
  const ids=new Set<string>();
  for(const t of value["transactions"] as unknown[]){
    if(!isObject(t)||typeof t["id"]!=="string"||!t["id"]||ids.has(t["id"])||typeof t["amountMinor"]!=="number"||!Number.isSafeInteger(t["amountMinor"])||t["amountMinor"]<=0||typeof t["reportingAmountMinor"]!=="number"||!Number.isSafeInteger(t["reportingAmountMinor"])||t["reportingAmountMinor"]<0||typeof t["fxRate"]!=="number"||!Number.isFinite(t["fxRate"])||t["fxRate"]<=0) throw new Error("Invalid or duplicate ledger record.");
    ids.add(t["id"]);
  }
  return value as unknown as HQState;
}
function decodeRecord(raw:unknown):WorkspaceRecord {
  if(!isObject(raw)||raw["id"]!==1||typeof raw["revision"]!=="number"||!Number.isInteger(raw["revision"])||raw["revision"]<0||typeof raw["updated_at"]!=="string"||(raw["updated_by"]!==null&&typeof raw["updated_by"]!=="string")) throw new Error("Invalid backend response.");
  return {...raw,payload:validateWorkspace(raw["payload"])} as unknown as WorkspaceRecord;
}

/** A dependency-free PostgREST adapter. No service-role key, browser token storage,
 * seed fallback, automatic initialization or automatic conflict retry. HQ6 must
 * provide authenticated MFA sessions and enable the isolated API schema. */
export class CoreWorkspaceRepository {
  private readonly base:string;
  private readonly assets:PrivateAssets;
  constructor(url:string,private readonly publishableKey:string,private readonly accessToken:AccessTokenProvider,private readonly request:typeof fetch=fetch){
    const u=new URL(url);
    if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.pathname!=="/"||!u.hostname.endsWith(".supabase.co")) throw new Error("Expected a hosted Supabase HTTPS project URL.");
    if(!publishableKey.startsWith("sb_publishable_")) throw new Error("A Supabase publishable key is required, never a privileged key.");
    this.base=u.origin+"/rest/v1/workspace";
    this.assets=new PrivateAssets(u.origin,publishableKey,accessToken,request);
  }
  private async call(method:"GET"|"POST"|"PATCH",query:string,body?:unknown):Promise<WorkspaceRecord[]> {
    const token=await this.accessToken();
    if(!token) throw new Error("Sign in to HQ before accessing the backend.");
    const res=await this.request.call(globalThis,this.base+query,{method,headers:{apikey:this.publishableKey,Authorization:"Bearer "+token,"Accept-Profile":"hq","Content-Profile":"hq","Content-Type":"application/json",Prefer:"return=representation"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),...(body===undefined?{}:{body:JSON.stringify(body)})});
    if(res.status===409||res.status===412)throw new WorkspaceConflict();
    if(!res.ok)throw new Error("HQ backend request failed ("+res.status+").");
    const rows:unknown=await res.json();
    if(!Array.isArray(rows))throw new Error("Invalid backend response.");
    const records=rows.map(decodeRecord);
    return Promise.all(records.map(async record=>({...record,payload:await this.assets.unpack(record.payload)})));
  }
  /** Only call after authoritative membership verification. Empty results are not proof of authorization. */
  async loadOptional():Promise<WorkspaceRecord|null> {
    const rows=await this.call("GET","?id=eq.1&select=*");
    if(rows.length>1)throw new Error("Unexpected workspace count.");
    return rows[0]??null;
  }
  async load():Promise<WorkspaceRecord> {
    const rows=await this.call("GET","?id=eq.1&select=*");
    if(rows.length!==1)throw new Error("HQ workspace unavailable or access denied. No demo fallback.");
    return rows[0]!;
  }
  /** Explicit initialization by an authorized member only. Never automatically seed. */
  async initialize(payload:HQState):Promise<WorkspaceRecord>{
    const rows=await this.call("POST","?select=*",{id:1,revision:0,payload:await this.assets.pack(validateWorkspace(payload))});
    if(rows.length!==1)throw new Error("HQ initialization was not confirmed.");
    return rows[0]!;
  }
  async save(expectedRevision:number,payload:HQState):Promise<WorkspaceRecord>{
    if(!Number.isInteger(expectedRevision)||expectedRevision<0||expectedRevision>=2147483647)throw new Error("Invalid workspace revision.");
    const rows=await this.call("PATCH","?id=eq.1&revision=eq."+expectedRevision+"&select=*",{revision:expectedRevision+1,payload:await this.assets.pack(validateWorkspace(payload))});
    if(rows.length!==1)throw new WorkspaceConflict();
    if(rows[0]!.revision!==expectedRevision+1)throw new Error("Unexpected revision returned by backend.");
    return rows[0]!;
  }
}
