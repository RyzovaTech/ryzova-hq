import { useEffect, useState, type FormEvent } from "react";
import { Plus, Pencil, Trash2, Save } from "lucide-react";
import type { HQState, Transaction } from "@/lib/hq/types";
import { todayISO } from "@/lib/hq/dates";
import { formatMoney, parseAmountToMinor } from "@/lib/hq/money";
import { getState, hq, newId, isPrivateWorkspace, commitPrivateWorkspace } from "@/lib/hq/store";
import { blankSheetRow, canEditSheet, isBlankRow, MAX_SHEET_ROWS, toSheetRow, type SheetRow } from "@/lib/hq/daily-sheet";
import type { QuickEntry } from "@/lib/hq/quick-entry";
import { Card, FormField, PageTitle, buttonPrimary, buttonSecondary, inputClass, displayMoney, Status } from "./shared";

export function DailySheet({state,go}:{state:HQState;go:(page:string)=>void}) {
  const [date,setDate]=useState(todayISO);
  const [account,setAccount]=useState(()=>state.accounts.find(a=>a.currency==="USD")?.id??"");
  const [fx,setFx]=useState("");
  const [drafts,setDrafts]=useState<SheetRow[]>(()=>[blankSheetRow(newId("tx"),date,account,fx)]);
  const [error,setError]=useState("");const [message,setMessage]=useState("");
  const [cancelId,setCancelId]=useState<string|null>(null);
  const dirty=drafts.some(r=>!isBlankRow(r));
  const queued=new Set(drafts.filter(r=>r.original).map(r=>r.id));
  const rows=state.transactions.filter(t=>t.date===date).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const paid=rows.filter(t=>t.status==="paid");
  const income=paid.reduce((s,t)=>s+(t.type==="income"?t.reportingAmountMinor:0),0);
  const expense=paid.reduce((s,t)=>s+(t.type==="expense"?t.reportingAmountMinor:0),0);
  const fresh=()=>blankSheetRow(newId("tx"),date,account,fx);
  const clearMessages=()=>{setError("");setMessage("");};
  const change=(id:string,patch:Partial<QuickEntry>)=>{clearMessages();setDrafts(old=>old.map(r=>r.id===id?{...r,entry:{...r.entry,...patch}}:r));};
  const remove=(id:string)=>{clearMessages();setDrafts(old=>{const next=old.filter(r=>r.id!==id);return next.length?next:[fresh()];});};
  const add=()=>{clearMessages();setDrafts(old=>old.length<MAX_SHEET_ROWS?[...old,fresh()]:old);};
  const queue=(t:Transaction,cancel=false)=>{clearMessages();setCancelId(null);if(queued.has(t.id)||drafts.length>=MAX_SHEET_ROWS){setError("Save or discard current rows first.");return;}setDrafts(old=>[...old.filter(r=>!isBlankRow(r)),{...toSheetRow(t),cancel}]);};
  const discard=()=>{setDrafts([fresh()]);setCancelId(null);clearMessages();};
  useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  const submit=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();clearMessages();
    try {
      const batch=drafts.map(r=>r.original?r:{...r,entry:{...r.entry,date,accountId:account,fxRate:fx}});
      const saved=hq.saveDailySheet(batch);
      setDrafts([fresh()]);if(isPrivateWorkspace()){try{await commitPrivateWorkspace();}catch{setError("Server save not confirmed. Entries remain staged; use Save workspace to retry, or sign out and reload. Do not enter the same rows again.");return;}}setMessage(saved.length+" ledger "+(saved.length===1?"entry":"entries")+" saved.");
    } catch(err){setError(err instanceof Error?err.message:"Unable to save sheet.");}
  };
  const total=(type:QuickEntry["type"])=>drafts.filter(r=>!r.cancel&&r.entry.type===type).reduce((s,r)=>s+Math.max(0,parseAmountToMinor(r.entry.amount)??0),0);
  const openFinance=()=>{if(dirty){setError("Save or discard pending rows before opening Finance.");return;}go("finance");};
  const targetSelect=(r:SheetRow)=><select aria-label={"Project for row "+(drafts.indexOf(r)+1)} className={inputClass} value={r.entry.target} onChange={e=>change(r.id,{target:e.target.value})}><option value="general">Ryzova General</option><optgroup label="Portfolio projects">{state.products.map(p=><option key={p.id} value={"product:"+p.id}>{p.name}</option>)}</optgroup><optgroup label="Client projects">{state.projects.map(p=><option key={p.id} value={"studio:"+p.id}>{p.name}</option>)}</optgroup></select>;
  return <div className="space-y-5">
    <PageTitle eyebrow="Daily workspace" title="Daily Sheet" subtitle="Enter multiple paid income and expense records in USD, then save once to the shared ledger." action={<button className={buttonSecondary} onClick={openFinance}>Advanced finance</button>}/>
    <Card className="p-4 sm:p-6"><div className="grid gap-3 sm:grid-cols-3">
      <FormField label="Sheet date" hint={dirty?"Save or discard changes to switch dates.":"Choose the day to record."}><input className={inputClass} type="date" value={date} disabled={dirty} onChange={e=>{if(!e.target.value)return;setDate(e.target.value);setDrafts([blankSheetRow(newId("tx"),e.target.value,account,fx)]);clearMessages();}}/></FormField>
      <FormField label="Default account for new rows"><select className={inputClass} value={account} onChange={e=>{setAccount(e.target.value);clearMessages();}}><option value="">Choose account</option>{state.accounts.map(a=><option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></FormField>
      {state.reportingCurrency!=="USD"&&<FormField label={"Manual "+state.reportingCurrency+" per USD (new rows)"} hint="Enter once per batch. Existing entries keep historical FX."><input className={inputClass} inputMode="decimal" value={fx} onChange={e=>{setFx(e.target.value);clearMessages();}}/></FormField>}
    </div></Card>
    <form onSubmit={submit} className="space-y-3">
      <Card className="overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-2 p-4"><h2 className="font-semibold">Pending entries and corrections</h2><span className="text-xs text-muted-foreground">{drafts.filter(r=>!isBlankRow(r)).length} pending · USD</span></div>
      <div className="hidden grid-cols-[minmax(150px,1fr)_110px_minmax(160px,1.4fr)_110px_44px] gap-2 border-y border-border px-4 py-2 text-xs text-muted-foreground lg:grid"><span>Project</span><span>Type</span><span>Description</span><span>Amount ($)</span><span/></div>
      <div className="divide-y divide-border/50">{drafts.map((r,i)=><div key={r.id} className="p-3 sm:p-4">
        {r.cancel?<div className="flex items-center justify-between gap-2"><p className="text-sm">Cancel record: {r.original?.description} · {formatMoney(r.original?.amountMinor??0,"USD")}</p><button type="button" className={buttonSecondary} onClick={()=>remove(r.id)}>Undo</button></div>:<>
        {r.original&&<p className="mb-2 text-xs text-gold">Correction · {r.original.description} · historical rate {r.original.fxRate}</p>}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(150px,1fr)_110px_minmax(160px,1.4fr)_110px_44px]">
          <div><span className="mb-1 block text-xs lg:hidden">Project</span>{targetSelect(r)}</div>
          <div><span className="mb-1 block text-xs lg:hidden">Type</span><select aria-label={"Type for row "+(i+1)} className={inputClass} value={r.entry.type} onChange={e=>change(r.id,{type:e.target.value as QuickEntry["type"]})}><option value="expense">Expense</option><option value="income">Income</option></select></div>
          <div><span className="mb-1 block text-xs lg:hidden">Description</span><input aria-label={"Description for row "+(i+1)} className={inputClass} placeholder="Description" maxLength={160} value={r.entry.description} onChange={e=>change(r.id,{description:e.target.value})}/></div>
          <div><span className="mb-1 block text-xs lg:hidden">Amount (USD)</span><input aria-label={"USD amount for row "+(i+1)} className={inputClass} inputMode="decimal" placeholder="0.00" value={r.entry.amount} onChange={e=>change(r.id,{amount:e.target.value})}/></div>
          <button type="button" aria-label={"Remove pending row "+(i+1)} className={buttonSecondary+" !px-2"} onClick={()=>remove(r.id)}><Trash2 size={15}/></button>
        </div>{r.original&&<p className="mt-2 text-xs text-muted-foreground">Payment account: {state.accounts.find(a=>a.id===r.entry.accountId)?.name??"Unknown"} · use Finance to change account or FX.</p>}</>}
      </div>)}</div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border p-4"><button type="button" className={buttonSecondary} disabled={drafts.length>=MAX_SHEET_ROWS} onClick={add}><Plus size={16}/> Add row</button><span className="ml-auto text-xs text-muted-foreground">Pending income {formatMoney(total("income"),"USD")} · expenses {formatMoney(total("expense"),"USD")} (not net changes)</span></div>
      </Card>
      {error&&<p role="alert" className="text-sm text-negative">{error}</p>}{message&&<p role="status" className="text-sm text-positive">{message}</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" className={buttonPrimary} disabled={!dirty}><Save size={16}/> Save sheet</button><button type="button" className={buttonSecondary} disabled={!dirty} onClick={discard}>Discard pending changes</button></div>
    </form>
    <div className="grid gap-3 sm:grid-cols-3">{[["Recorded paid income",income],["Recorded paid expenses",expense],["Income less expenses",income-expense]].map(([label,value])=><Card key={String(label)} className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold">{displayMoney(state,Number(value))}</p></Card>)}</div>
    <Card className="overflow-hidden"><h2 className="p-4 text-sm font-semibold">Recorded ledger · {date}</h2><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-y border-border text-xs text-muted-foreground"><tr>{["Project","Description","Type","Status","Original amount","Actions"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{rows.map(t=><tr key={t.id} className="border-b border-border/50"><td className="p-3">{state.products.find(p=>p.id===t.productId)?.name??state.projects.find(p=>p.id===t.projectId)?.name??"Ryzova General"}</td><td className="p-3">{t.description}</td><td className="p-3">{t.type.replaceAll("_"," ")}</td><td className="p-3"><Status value={t.status}/></td><td className="p-3">{formatMoney(t.amountMinor,t.currency)}</td><td className="p-3">{queued.has(t.id)?<span className="text-xs">Pending change</span>:canEditSheet(t)?<div className="flex gap-2"><button type="button" aria-label={"Edit "+t.description} className={buttonSecondary+" !px-2"} onClick={()=>queue(t)}><Pencil size={14}/></button><button type="button" className={buttonSecondary+" !px-2"} onClick={()=>setCancelId(t.id)}>Cancel entry</button></div>:<button type="button" className={buttonSecondary} onClick={openFinance}>Finance</button>}</td></tr>)}</tbody></table>{!rows.length&&<p className="p-4 text-sm text-muted-foreground">No saved entries on this date.</p>}</div></Card>
    {cancelId&&<Card className="p-4"><p className="text-sm">Cancel this ledger entry? The original record is retained and excluded from totals after saving.</p><div className="mt-2 flex gap-2"><button className={buttonSecondary} onClick={()=>setCancelId(null)}>Keep entry</button><button className={buttonPrimary} onClick={()=>{const t=getState().transactions.find(x=>x.id===cancelId);if(t&&canEditSheet(t))queue(t,true);else{setCancelId(null);setError("Record no longer editable.");}}}>Queue cancellation</button></div></Card>}
    <p className="text-xs text-muted-foreground">Test records only. Private edits require server confirmation. Totals exclude refunds, transfers and unpaid invoices; advanced Finance shows the complete ledger. Save before leaving this page.</p>
  </div>;
}
