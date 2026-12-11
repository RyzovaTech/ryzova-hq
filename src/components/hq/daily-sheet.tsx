import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import type { HQState } from "@/lib/hq/types";
import { todayISO } from "@/lib/hq/dates";
import { formatMoney } from "@/lib/hq/money";
import { hq } from "@/lib/hq/store";
import { prepareQuickEntry, type QuickEntry } from "@/lib/hq/quick-entry";
import { Card, FormField, PageTitle, buttonPrimary, buttonSecondary, inputClass, displayMoney } from "./shared";

export function DailySheet({state,go}:{state:HQState;go:(page:string)=>void}) {
  const [entry,setEntry]=useState<QuickEntry>(()=>({date:todayISO(),target:"general",type:"expense",amount:"",description:"",accountId:state.accounts.find(a=>a.currency==="USD")?.id??"",fxRate:""}));
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const change=(patch:Partial<QuickEntry>)=>{setEntry(old=>({...old,...patch}));setError("");setMessage("");};
  const rows=state.transactions.filter(t=>t.date===entry.date).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const paid=rows.filter(t=>t.status==="paid");
  const income=paid.reduce((s,t)=>s+(t.type==="income"?t.reportingAmountMinor:0),0);
  const expense=paid.reduce((s,t)=>s+(t.type==="expense"?t.reportingAmountMinor:0),0);
  const submit=(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    try {
      hq.saveTransaction(prepareQuickEntry(state,entry));
      setEntry(old=>({...old,amount:"",description:""}));setError("");setMessage("Demo entry saved to the shared ledger.");
    } catch(err) {setError(err instanceof Error?err.message:"Unable to save entry.");setMessage("");}
  };
  return <div className="space-y-5">
    <PageTitle eyebrow="Daily workspace" title="Daily Sheet" subtitle="Record paid income or expenses once. The same ledger feeds the rest of HQ." action={<button className={buttonSecondary} onClick={()=>go("finance")}>Full finance ledger</button>}/>
    <Card className="p-4 sm:p-6">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Date"><input className={inputClass} type="date" required value={entry.date} onChange={e=>change({date:e.target.value})}/></FormField>
          <FormField label="Project"><select className={inputClass} value={entry.target} onChange={e=>change({target:e.target.value})}><option value="general">Ryzova General</option><optgroup label="Products">{state.products.map(p=><option key={p.id} value={"product:"+p.id}>{p.name}</option>)}</optgroup><optgroup label="Studio projects">{state.projects.map(p=><option key={p.id} value={"studio:"+p.id}>{p.name}</option>)}</optgroup></select></FormField>
          <FormField label="Type"><select className={inputClass} value={entry.type} onChange={e=>change({type:e.target.value as QuickEntry["type"]})}><option value="expense">Expense</option><option value="income">Income</option></select></FormField>
          <FormField label="Amount (USD)"><input className={inputClass} inputMode="decimal" required placeholder="0.00" value={entry.amount} onChange={e=>change({amount:e.target.value})}/></FormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Description"><input className={inputClass} required maxLength={160} value={entry.description} onChange={e=>change({description:e.target.value})} placeholder="e.g. Hosting or software sale"/></FormField>
          <FormField label="Payment account"><select className={inputClass} required value={entry.accountId} onChange={e=>change({accountId:e.target.value})}><option value="">Choose account</option>{state.accounts.map(a=><option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></FormField>
        </div>
        {state.reportingCurrency!=="USD"&&<FormField label={"Manual FX: "+state.reportingCurrency+" per USD"} hint="Demo ledger uses the existing reporting currency until HQ7. Enter an explicit conversion rate."><input className={inputClass} type="number" min="0.000001" step="any" required value={entry.fxRate} onChange={e=>change({fxRate:e.target.value})}/></FormField>}
        {error&&<p role="alert" className="text-sm text-negative">{error}</p>}
        {message&&<p role="status" className="text-sm text-positive">{message}</p>}
        <div className="flex flex-wrap gap-2"><button className={buttonPrimary} type="submit"><Plus size={16}/> Record entry</button><button className={buttonSecondary} type="button" onClick={()=>go("finance")}>Advanced finance</button></div>
        <p className="text-xs text-muted-foreground">Paid transactions only here. Use Finance for invoices, refunds, transfers and other payment details. Demo data only.</p>
      </form>
    </Card>
    <div className="grid gap-3 sm:grid-cols-3">{[["Paid income",income],["Paid expenses",expense],["Income less expenses",income-expense]].map(([label,value])=><Card key={String(label)} className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold">{displayMoney(state,Number(value))}</p></Card>)}</div>
    <Card className="overflow-hidden"><h2 className="p-4 text-sm font-semibold">Entries · {entry.date}</h2><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="border-y border-border text-xs text-muted-foreground"><tr>{["Project","Description","Type","Status","Original amount"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{rows.map(t=><tr key={t.id} className="border-b border-border/50"><td className="p-3">{state.products.find(p=>p.id===t.productId)?.name??state.projects.find(p=>p.id===t.projectId)?.name??"Ryzova General"}</td><td className="p-3">{t.description}</td><td className="p-3">{t.type.replaceAll("_"," ")}</td><td className="p-3">{t.status}</td><td className="p-3">{formatMoney(t.amountMinor,t.currency)}</td></tr>)}</tbody></table>{!rows.length&&<p className="p-4 text-sm text-muted-foreground">No entries on this date.</p>}</div><p className="p-4 text-xs text-muted-foreground">Edit, delete or export in Finance. Full editable multi-row sheet is HQ3 scope.</p></Card>
  </div>;
}
