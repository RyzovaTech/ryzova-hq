import type { HQState } from "./types";
import {decodeStudioSnapshot,type StudioCommand,type StudioSnapshot} from "./studio-operator";
import {parseStudioReceiptExport,type StudioReceiptEvent} from "./studio-receipt-import";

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
  constructor(url:string,private readonly publishableKey:string,private readonly accessToken:AccessTokenProvider,private readonly request:typeof fetch=fetch){
    const u=new URL(url);
    if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.pathname!=="/"||!u.hostname.endsWith(".supabase.co")) throw new Error("Expected a hosted Supabase HTTPS project URL.");
    if(!publishableKey.startsWith("sb_publishable_")) throw new Error("A Supabase publishable key is required, never a privileged key.");
    this.base=u.origin+"/rest/v1/workspace";
  }
  private async call(method:"GET"|"POST"|"PATCH",query:string,body?:unknown):Promise<WorkspaceRecord[]> {
    const token=await this.accessToken();
    if(!token) throw new Error("Sign in to HQ before accessing the backend.");
    const res=await this.request(this.base+query,{method,headers:{apikey:this.publishableKey,Authorization:"Bearer "+token,"Accept-Profile":"hq","Content-Profile":"hq","Content-Type":"application/json",Prefer:"return=representation"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),...(body===undefined?{}:{body:JSON.stringify(body)})});
    if(res.status===409||res.status===412)throw new WorkspaceConflict();
    if(!res.ok)throw new Error("HQ backend request failed ("+res.status+").");
    const rows:unknown=await res.json();
    if(!Array.isArray(rows))throw new Error("Invalid backend response.");
    return rows.map(decodeRecord);
  }
  private async studioOperatorCall(name:"hq_operator_snapshot"|"hq_operator_command",body:unknown):Promise<unknown>{
    const token=await this.accessToken();
    if(!token)throw new Error("Authorized HQ session required.");
    const response=await this.request(new URL(this.base).origin+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:this.publishableKey,Authorization:"Bearer "+token,"Accept-Profile":"studio","Content-Profile":"studio","Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error("Studio operator request not confirmed (HTTP "+response.status+").");
    return response.json() as Promise<unknown>;
  }
  async readStudioOperatorSnapshot():Promise<StudioSnapshot>{
    return decodeStudioSnapshot(await this.studioOperatorCall("hq_operator_snapshot",{}));
  }
  async executeStudioCommand(command:StudioCommand):Promise<Record<string,unknown>>{
    const v=await this.studioOperatorCall("hq_operator_command",{p_request_id:command.requestId,p_action:command.action,p_payload:command.payload});
    if(!isObject(v)||Object.keys(v).length!==1)throw new Error("Studio command result not confirmed.");
    const expected={approve:"order_id",receipt:"receipt_id",preview:"preview_id",qa:"qa_recorded",reverse:"reversal_recorded",release:"manifest_registered"}[command.action];
    const result=v[expected];
    if((command.action==="approve"||command.action==="receipt"||command.action==="preview")?(typeof result!=="string"||!result):result!==true)throw new Error("Studio command result not confirmed.");
    return v;
  }
  async readStudioReceiptFeed(from:string,to:string):Promise<StudioReceiptEvent[]> {
    const valid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
    if(!valid(from)||!valid(to)||from>to)throw new Error("Choose a valid receipt date range.");
    const token=await this.accessToken();
    if(!token)throw new Error("Sign in to HQ before accessing Studio receipts.");
    const origin=new URL(this.base).origin;
    const headers={apikey:this.publishableKey,Authorization:"Bearer "+token,"Accept-Profile":"studio",Prefer:"count=exact"};
    const get=(path:string)=>this.request(origin+"/rest/v1/"+path,{method:"GET",headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
    const member=await get("hq_receipt_readers?select=user_id&limit=2");
    if(!member.ok)throw new Error("Studio receipt feed unavailable.");
    const membership:unknown=await member.json();
    if(!Array.isArray(membership)||membership.length!==1||!isObject(membership[0])||typeof membership[0]["user_id"]!=="string")throw new Error("Studio receipt reader access denied.");
    const q=new URLSearchParams({select:"source_id,amount_cents,occurred_at,event_type,order_id",order:"occurred_at.asc,source_id.asc",limit:"501",and:"(occurred_at.gte."+from+"T00:00:00.000Z,occurred_at.lte."+to+"T23:59:59.999Z)"});
    const res=await get("hq_receipt_feed?"+q.toString());
    if(!res.ok)throw new Error("Studio receipt feed unavailable.");
    const raw:unknown=await res.json();
    const total=res.headers.get("Content-Range")?.split("/").at(-1);
    if(!Array.isArray(raw)||!total||!/^\d+$/.test(total)||Number(total)!==raw.length||raw.length>500)throw new Error("Incomplete or oversized receipt batch. Narrow the date range.");
    if(raw.length===0)return [];
    return parseStudioReceiptExport(JSON.stringify(raw));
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
    const rows=await this.call("POST","?select=*",{id:1,revision:0,payload:validateWorkspace(payload)});
    if(rows.length!==1)throw new Error("HQ initialization was not confirmed.");
    return rows[0]!;
  }
  async save(expectedRevision:number,payload:HQState):Promise<WorkspaceRecord>{
    if(!Number.isInteger(expectedRevision)||expectedRevision<0||expectedRevision>=2147483647)throw new Error("Invalid workspace revision.");
    const rows=await this.call("PATCH","?id=eq.1&revision=eq."+expectedRevision+"&select=*",{revision:expectedRevision+1,payload:validateWorkspace(payload)});
    if(rows.length!==1)throw new WorkspaceConflict();
    if(rows[0]!.revision!==expectedRevision+1)throw new Error("Unexpected revision returned by backend.");
    return rows[0]!;
  }
}
