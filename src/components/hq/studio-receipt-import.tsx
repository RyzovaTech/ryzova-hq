import {useState} from "react";
import {todayISO} from "@/lib/hq/dates";
import type {HQState} from "@/lib/hq/types";
import {hq,usePrivateStatus} from "@/lib/hq/store";
import {planStudioReceiptImport} from "@/lib/hq/studio-receipt-import";
import {Card,buttonPrimary,inputClass} from "./shared";

export function StudioReceiptImport({state}:{state:HQState}){
 const status=usePrivateStatus();
 const [raw,setRaw]=useState("");
 const [from,setFrom]=useState(todayISO());const [to,setTo]=useState(todayISO());
 const [busy,setBusy]=useState(false);
 const [account,setAccount]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const [message,setMessage]=useState("");
 const banks=state.accounts.filter(a=>a.currency==="USD"&&a.type==="bank");
 let preview:ReturnType<typeof planStudioReceiptImport>|null=null;
 let problem="";
 if(raw&&account){try{preview=planStudioReceiptImport(state,raw,account);}catch(e){problem=e instanceof Error?e.message:"Invalid export.";}}
 return <Card className="mb-6 space-y-3 p-5">
  <h2 className="text-lg font-semibold">Studio receipt reconciliation</h2>
  <p className="text-xs text-muted-foreground">Private candidate. Import only an independently reviewed internal Studio receipt export that matches your bank statement. Fetch the authorized Core receipt feed or use a reviewed export. Bank reconciliation and explicit save remain required. Do not import a seller-supplied payment screenshot or manually duplicate an existing entry. Reversals are treated as refunds in this candidate; confirm accounting treatment.</p>
  <label className="block text-sm">Reconciled USD bank account<select className={inputClass} value={account} onChange={e=>{setAccount(e.target.value);setConfirmed(false);setMessage("");}}><option value="">Choose account</option>{banks.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
  <div className="flex flex-wrap items-end gap-3"><label className="text-sm">From (UTC)<input type="date" className={inputClass} value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="text-sm">To (UTC)<input type="date" className={inputClass} value={to} onChange={e=>setTo(e.target.value)}/></label><button className={buttonPrimary} disabled={busy||status!=="clean"||!from||!to} onClick={async()=>{setBusy(true);setConfirmed(false);setRaw("");setMessage("");try{const rows=await hq.readStudioReceipts(from,to);if(rows.length)setRaw(JSON.stringify(rows));setMessage(rows.length?rows.length+" Core receipt events loaded for review.":"No receipt events in this range.");}catch(e){setMessage(e instanceof Error?e.message:"Feed unavailable.");}finally{setBusy(false);}}}>{busy?"Loading…":"Load Core receipt feed"}</button></div>
  <label className="block text-sm">Internal receipt JSON<textarea className={inputClass+" min-h-28"} value={raw} maxLength={500000} onChange={e=>{setRaw(e.target.value);setConfirmed(false);setMessage("");}}/></label>
  {problem&&<p role="alert" className="text-xs text-negative">{problem}</p>}
  {preview&&<div className="text-sm"><p>New events: {preview.additions.length} · Already imported: {preview.replayed}</p><p>Income: USD {(preview.incomeMinor/100).toFixed(2)} · Reversals: USD {(preview.refundMinor/100).toFixed(2)}</p></div>}
  <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I confirmed the export provenance, actual bank movements, target account, reversal treatment, and absence of manually duplicated entries.</label>
  <button className={buttonPrimary} disabled={busy||status!=="clean"||!confirmed||!preview?.additions.length} onClick={()=>{try{const p=hq.stageStudioReceipts(raw,account);setRaw("");setConfirmed(false);setMessage(p.additions.length+" events staged. Use Save workspace to persist; no server confirmation yet.");}catch(e){setMessage(e instanceof Error?e.message:"Staging failed.");}}}>Stage reviewed receipts</button>
  {status!=="clean"&&<p className="text-xs text-muted-foreground">Save or reload existing changes before staging another batch.</p>}
  {message&&<p role="status" className="text-xs">{message}</p>}
 </Card>;
}
