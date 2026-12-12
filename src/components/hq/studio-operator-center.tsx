import {useState} from "react";
import {hq,usePrivateStatus} from "@/lib/hq/store";
import {ACTION_FIELDS,OP_ACTIONS,buildStudioCommand,type StudioAction,type StudioCommand,type StudioSnapshot} from "@/lib/hq/studio-operator";
import {Card,buttonPrimary,buttonSecondary,inputClass} from "./shared";
const labels:Record<StudioAction,string>={approve:"Approve scope",receipt:"Verify payment",preview:"Publish preview record",qa:"Record QA",reverse:"Record reversal",release:"Register source release"};
function rowLabel(r:Record<string,unknown>){return [r["client_ref"],r["package_id"],r["milestone"],r["status"],r["revision"]===undefined?undefined:"Revision "+String(r["revision"]),r["id"]].filter(v=>v!==undefined).map(String).join(" · ");}
export function StudioOperatorCenter(){
 const status=usePrivateStatus();
 const [snapshot,setSnapshot]=useState<StudioSnapshot|null>(null);
 const [action,setAction]=useState<StudioAction>("approve");
 const [values,setValues]=useState<Record<string,string|boolean>>({});
 const [pending,setPending]=useState<StudioCommand|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const load=async()=>{setBusy(true);setMessage("");setSnapshot(null);setConfirmed(false);try{setSnapshot(await hq.readStudioOperatorSnapshot());}catch{setMessage("Operator data unavailable. Check private authorization and candidate deployment.");}finally{setBusy(false);}};
 const execute=async(command:StudioCommand)=>{
  setBusy(true);setPending(command);setMessage("");
  try{
   await hq.executeStudioCommand(command);
   setPending(null);setValues({});setConfirmed(false);setSnapshot(null);
   setMessage("Studio command confirmed. Reload operations to see current state. Financial ledger reconciliation remains separate.");
  }catch{setMessage("Command not confirmed. Retry the same command ID only, or reconcile the actual order before starting a new command.");}
  finally{setBusy(false);}
 };
 const prepare=()=>{if(!snapshot||!confirmed)return;try{const c=buildStudioCommand(action,values,snapshot,crypto.randomUUID());setPending(c);setConfirmed(false);setMessage("Review the prepared command below; nothing has been submitted.");}catch(e){setMessage(e instanceof Error?e.message:"Invalid command.");}};
 return <Card className="mb-6 space-y-4 p-5">
  <h2 className="text-lg font-semibold">Studio operator control center</h2><p className="text-xs text-muted-foreground">Private candidate. Authorized HQ MFA session and separate Studio operator membership required. No automatic payment verification or source upload. Latest bounded records only; reconcile actual bank activity and externally reviewed archives before confirming.</p>
  <button className={buttonSecondary} disabled={busy||!!pending||status!=="clean"} onClick={()=>void load()}>Load Studio operations</button>
  {snapshot&&<><div className="grid gap-2 sm:grid-cols-2">{(Object.keys(snapshot) as (keyof StudioSnapshot)[]).map(k=><div key={k} className="rounded-lg border p-3"><p className="font-semibold capitalize">{k} · {snapshot[k].length} shown</p><div className="max-h-56 overflow-auto">{snapshot[k].map(r=><details key={String(r["id"])} className="border-t py-2 text-xs"><summary className="break-all">{rowLabel(r)}</summary><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(r,null,2)}</pre></details>)}</div></div>)}</div>
  <label className="block text-sm">Operation<select className={inputClass} value={action} disabled={busy||!!pending} onChange={e=>{setAction(e.target.value as StudioAction);setValues({});setConfirmed(false);}}>{OP_ACTIONS.map(a=><option key={a} value={a}>{labels[a]}</option>)}</select></label>
  <div className="grid gap-3 sm:grid-cols-2">{ACTION_FIELDS[action].map(f=><label key={f.key} className="block text-sm">{f.label}{f.kind==="confirm"?<input className="ml-2" type="checkbox" checked={values[f.key]===true} disabled={busy||!!pending} onChange={e=>{setValues(v=>({...v,[f.key]:e.target.checked}));setConfirmed(false);}}/>:f.source?<select className={inputClass} value={String(values[f.key]??"")} disabled={busy||!!pending} onChange={e=>{setValues(v=>({...v,[f.key]:e.target.value}));setConfirmed(false);}}><option value="">Choose…</option>{snapshot[f.source].map(r=><option key={String(r["id"])} value={String(r["id"])}>{rowLabel(r)}</option>)}</select>:<input className={inputClass} value={String(values[f.key]??"")} disabled={busy||!!pending} maxLength={f.max&&f.kind==="text"?f.max:2000} onChange={e=>{setValues(v=>({...v,[f.key]:e.target.value}));setConfirmed(false);}}/>}</label>)}</div>
  {!pending&&<><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I reviewed the actual scope, evidence and requested operation.</label><button className={buttonPrimary} disabled={!confirmed||busy||status!=="clean"} onClick={prepare}>Prepare command</button></>}
  </>}
  {pending&&<div className="space-y-2 rounded-lg border p-3"><p className="font-semibold">{labels[pending.action]} · prepared request</p><p className="break-all text-xs">{pending.requestId}</p><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify({...pending.payload,...("bank_reference" in pending.payload?{bank_reference:"[reviewed bank reference]"}:{})},null,2)}</pre><button className={buttonPrimary} disabled={busy||status!=="clean"} onClick={()=>void execute(pending)}>Confirm / retry exact command</button><button className={buttonSecondary} disabled={busy} onClick={()=>{if(window.confirm("If a command was submitted, it may have completed. Reconcile actual records before starting a new command. Discard this local request?")){setPending(null);setSnapshot(null);setValues({});setMessage("Local request discarded. Reload and reconcile before further actions.");}}}>Discard local request</button></div>}
  {message&&<p role="status" className="text-sm">{message}</p>}
 </Card>;
}
