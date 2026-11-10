import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownCircle, ArrowUpCircle, Banknote, Download, Pencil, Plus, Receipt, Search, Trash2, Wallet, X } from "lucide-react";
import type { HQState, Transaction, TransactionType, PaymentStatus } from "@/lib/hq/types";
import { cashBalance, currentRate, rateForDate, expensesByCategory, pnl } from "@/lib/hq/calc";
import { fmtDate, todayISO } from "@/lib/hq/dates";
import { parseAmountToMinor, minorToInput, formatMoney } from "@/lib/hq/money";
import { hq } from "@/lib/hq/store";
import { downloadCSV, transactionsToRows } from "@/lib/hq/csv";
import { PAYMENT_METHODS, PAYMENT_STATUS, TX_TYPES } from "@/lib/hq/constants";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, MetricCard, PageTitle, Status, buttonPrimary, buttonSecondary } from "./shared";
import { FinanceControls } from "./finance-controls";
import { FinanceReview } from "./finance-review";

type Draft = { id?: string; createdAt?: string; date: string; type: TransactionType; amount: string; currency: string; fxRate: string; status: PaymentStatus; businessUnitId: string; productId: string; projectId: string; categoryId: string; paymentMethod: Transaction["paymentMethod"]; accountId: string; toAccountId: string; description: string; reference: string; notes: string; direction: "in"|"out"; tags:string[]; recurringId?:string|undefined };
const fresh = (s: HQState, type: TransactionType = "income"): Draft => ({ date:todayISO(),type,amount:"",currency:s.reportingCurrency,fxRate:"1",status:"paid",businessUnitId:"bu-products",productId:"",projectId:"",categoryId:"",paymentMethod:"bank_transfer",accountId:s.accounts[0]?.id??"",toAccountId:"",description:"",reference:"",notes:"",direction:"in",tags:[] });
const toDraft=(t:Transaction):Draft=>({id:t.id,createdAt:t.createdAt,date:t.date,type:t.type,amount:minorToInput(t.amountMinor),currency:t.currency,fxRate:String(t.fxRate),status:t.status,businessUnitId:t.businessUnitId,productId:t.productId??"",projectId:t.projectId??"",categoryId:t.categoryId??"",paymentMethod:t.paymentMethod,accountId:t.accountId,toAccountId:t.toAccountId??"",description:t.description,reference:t.reference??"",notes:t.notes??"",direction:t.direction??"in",tags:[...t.tags],recurringId:t.recurringId});

export function Finance({state, quickAdd, closeQuickAdd}:{state:HQState;quickAdd:number;closeQuickAdd:()=>void}) {
  const [draft,setDraft]=useState<Draft|null>(null);
  const [search,setSearch]=useState("");
  const [typeFilter,setTypeFilter]=useState("all");
  const [statusFilter,setStatusFilter]=useState("all");
  const [error,setError]=useState("");
  const [confirmDelete,setConfirmDelete]=useState<string|null>(null);
  const [lastAdd,setLastAdd]=useState(0);
  useEffect(() => { if (quickAdd > lastAdd) { setLastAdd(quickAdd); setDraft(fresh(state)); setError(""); closeQuickAdd(); } }, [quickAdd, lastAdd, state, closeQuickAdd]);

  const range=state.ui.dateRange;
  const inRange=useMemo(()=>state.transactions.filter(t=>t.date>=range.from && t.date<=range.to),[state.transactions,range.from,range.to]);
  const stats=pnl(inRange);
  const txs=useMemo(()=>inRange.filter(t=>(typeFilter==="all"||t.type===typeFilter)&&(statusFilter==="all"||t.status===statusFilter)&&[t.description,t.reference??"",t.currency,t.type,state.products.find(p=>p.id===t.productId)?.name??""].join(" ").toLowerCase().includes(search.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt)),[inRange,typeFilter,statusFilter,search,state.products]);
  const categories=expensesByCategory(state,range);
  const update=(partial:Partial<Draft>)=>setDraft(d=>d?{...d,...partial}:d);
  const open=(t?:Transaction,type:TransactionType="income")=>{setDraft(t?toDraft(t):fresh(state,type));setError("");};
  const submit=(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    if(!draft)return;
    const amountMinor=parseAmountToMinor(draft.amount);
    const fxRate=draft.currency===state.reportingCurrency?1:Number(draft.fxRate);
    if(amountMinor==null||amountMinor<=0||!Number.isSafeInteger(amountMinor)){setError("Enter a positive valid amount.");return;}
    if(!Number.isFinite(fxRate)||fxRate<=0||fxRate>1_000_000){setError("Enter a valid positive exchange rate.");return;}
    if(!draft.description.trim()){setError("Description is required.");return;}
    const parsedDate=new Date(draft.date+"T12:00:00Z");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)||Number.isNaN(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==draft.date){setError("Choose a valid calendar date.");return;}
    if(!Number.isSafeInteger(Math.round(amountMinor*fxRate))){setError("Converted amount is too large to record safely.");return;}
    if(!state.accounts.some(a=>a.id===draft.accountId)||!state.businessUnits.some(b=>b.id===draft.businessUnitId)){setError("Select a valid account and business unit.");return;}
    if(draft.productId&&!state.products.some(p=>p.id===draft.productId)){setError("Select a valid product.");return;}
    if(draft.projectId&&!state.projects.some(p=>p.id===draft.projectId)){setError("Select a valid Studio project.");return;}
    if(draft.productId&&draft.projectId){setError("Choose a product or Studio project, not both.");return;}
    const chosenCategory=state.categories.find(c=>c.id===draft.categoryId);
    if(draft.categoryId&&(!chosenCategory||chosenCategory.kind!==(draft.type==="expense"?"expense":"income"))){setError("Select a category matching the transaction type.");return;}
    const ref=draft.reference.trim().toLowerCase();
    if(ref&&state.transactions.some(t=>t.id!==draft.id&&t.reference?.trim().toLowerCase()===ref)){setError("That transaction reference is already used.");return;}
    if(draft.type==="transfer"&&(!draft.toAccountId||draft.toAccountId===draft.accountId||!state.accounts.some(a=>a.id===draft.toAccountId))){setError("Choose a different valid receiving account for a transfer.");return;}
    hq.saveTransaction({...(draft.id?{id:draft.id}:{}),...(draft.createdAt?{createdAt:draft.createdAt}:{}),date:draft.date,type:draft.type,amountMinor,currency:draft.currency,fxRate:draft.currency===state.reportingCurrency?1:fxRate,businessUnitId:draft.businessUnitId,productId:draft.productId||undefined,projectId:draft.projectId||undefined,categoryId:draft.categoryId||undefined,direction:draft.type==="adjustment"?draft.direction:undefined,recurringId:draft.recurringId,paymentMethod:draft.paymentMethod,accountId:draft.accountId,toAccountId:draft.type==="transfer"?draft.toAccountId:undefined,description:draft.description.trim(),reference:draft.reference.trim()||undefined,notes:draft.notes.trim()||undefined,status:draft.status,tags:draft.tags});
    setDraft(null);setError("");
  };
  return <div>
    <PageTitle eyebrow="Business / Finance" title="Financial control" subtitle="One clean ledger for company, products and Studio. Every figure comes from the same demo records." action={<div className="flex flex-wrap gap-2"><button className={buttonSecondary} onClick={()=>downloadCSV("ryzova-hq-demo-transactions.csv",transactionsToRows(state,txs))}><Download size={15}/> Export CSV</button><button className={buttonPrimary} onClick={()=>open()}><Plus size={16}/> New entry</button></div>}/>
    <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Recorded revenue" value={displayMoney(state,stats.revenue,true)} icon={ArrowDownCircle} hint="includes unpaid invoices"/>
      <MetricCard label="Recorded expenses" value={displayMoney(state,stats.expenses,true)} icon={ArrowUpCircle} hint="excludes founder withdrawals"/>
      <MetricCard label="Profit / loss" value={displayMoney(state,stats.profit,true)} icon={Banknote} hint="not audited financial statements" accent/>
      <MetricCard label="All-time cash balance" value={displayMoney(state,cashBalance(state),true)} icon={Wallet} hint="paid flows and opening balances"/>
    </div>
    <div className="grid gap-4 2xl:grid-cols-[1fr_290px]">
      <Card className="min-w-0 overflow-hidden">
        <div className="p-5 sm:p-6">
          <CardTitle title="Transactions" subtitle={`${txs.length} matching entries · ${range.from} to ${range.to}`}/>
          <div className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_150px]">
            <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-3 text-muted-foreground"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search transactions..." className={inputClass+" pl-9"}/></div>
            <select aria-label="Filter transaction type" className={inputClass} value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="all">All types</option>{TX_TYPES.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select>
            <select aria-label="Filter payment status" className={inputClass} value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{PAYMENT_STATUS.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead className="border-y border-border/60 bg-background/25 text-[10px] uppercase tracking-[.15em] text-muted-foreground"><tr><th className="px-5 py-3 font-medium">Transaction</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Amount</th><th className="px-5 py-3 text-right font-medium">Actions</th></tr></thead>
            <tbody className="divide-y divide-border/40">{txs.slice(0,100).map(t=><tr key={t.id} className="transition hover:bg-accent/50"><td className="max-w-[260px] px-5 py-3.5"><div className="truncate text-xs font-medium">{t.description}</div><div className="mt-1 truncate text-[10px] text-muted-foreground">{t.reference||state.businessUnits.find(b=>b.id===t.businessUnitId)?.name} · {t.currency}</div></td><td className="px-4 py-3 text-xs text-muted-foreground">{fmtDate(t.date)}</td><td className="px-4 py-3 text-xs capitalize">{t.type.replaceAll("_"," ")}</td><td className="px-4 py-3"><Status value={t.status}/></td><td className={`px-4 py-3 text-right text-xs font-semibold ${t.type==="expense"?"text-negative":t.type==="income"?"text-positive":""}`}>{t.type==="expense"?"−":t.type==="income"?"+":""}{formatMoney(t.amountMinor,t.currency)}</td><td className="px-5 py-3"><div className="flex justify-end gap-2"><button aria-label={"Edit "+t.description} onClick={()=>open(t)} className="rounded-lg p-2 text-muted-foreground hover:bg-background hover:text-gold"><Pencil size={14}/></button><button aria-label={"Delete "+t.description} onClick={()=>setConfirmDelete(t.id)} className="rounded-lg p-2 text-muted-foreground hover:bg-background hover:text-negative"><Trash2 size={14}/></button></div></td></tr>)}</tbody>
          </table>{!txs.length&&<div className="p-6"><Empty title="No matching entries" detail="Try another filter or record a demo transaction."/></div>}
        </div>
        {txs.length>100&&<p className="border-t border-border px-5 py-3 text-[11px] text-muted-foreground">Showing first 100 matching records. Narrow your filters to find older entries, or export the full filtered CSV.</p>}
      </Card>
      <div className="space-y-4">
        <Card className="p-5"><CardTitle title="Cash movement" subtitle="Separately tracked from earned revenue"/><div className="mt-5 space-y-3 text-xs">{[["Cash received",stats.cashReceipts],["Pending receivables",stats.pendingReceivables],["Overdue receivables",stats.overdueReceivables],["Founder capital added",stats.contributions],["Founder withdrawals",stats.withdrawals]].map(([label,val])=><div className="flex justify-between gap-3" key={String(label)}><span className="text-muted-foreground">{label}</span><span className="font-medium">{displayMoney(state,Number(val),true)}</span></div>)}</div></Card>
        <Card className="p-5"><CardTitle title="Expense categories" subtitle="Selected period"/><div className="mt-5 space-y-4">{categories.slice(0,6).map((x,i)=><div key={x.id}><div className="mb-2 flex items-center justify-between gap-2 text-[11px]"><span>{x.name}</span><span className="text-muted-foreground">{displayMoney(state,x.value,true)}</span></div><div className="h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-gold/80" style={{width:Math.round(100*x.value/Math.max(1,categories[0]?.value??1))+"%",opacity:1-i*.11}}/></div></div>)}</div></Card>
        <Card className="p-5"><CardTitle title="USD ↔ LKR · Sample FX" subtitle="Not a live exchange-rate feed"/><div className="mt-4 flex items-center justify-between rounded-xl bg-background/50 px-4 py-3 text-sm"><span>1 USD</span><span className="font-semibold text-gold">{currentRate(state,"USD","LKR").toFixed(2)} LKR</span></div><p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Historical transaction rates are preserved at entry time. Change future demo conversion rates in the settings module.</p></Card>
      </div>
    </div>
    <FinanceControls state={state}/>
    <FinanceReview state={state}/>
    {draft&&<div role="presentation" className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-[#020B18]/75 p-4 backdrop-blur-sm" onMouseDown={e=>{if(e.target===e.currentTarget)setDraft(null)}}>
      <div role="dialog" aria-modal="true" aria-labelledby="finance-dialog" className="my-auto w-full max-w-2xl rounded-[24px] border border-border bg-card p-5 shadow-2xl sm:p-7">
        <div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-[.2em] text-gold">Finance / Ledger</p><h2 id="finance-dialog" className="mt-1 text-xl font-semibold">{draft.id?"Edit transaction":"New transaction"}</h2></div><button aria-label="Close" onClick={()=>setDraft(null)} className="rounded-lg p-2 text-muted-foreground hover:bg-muted"><X size={18}/></button></div>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2"><FormField label="Transaction type"><select className={inputClass} value={draft.type} onChange={e=>update({type:e.target.value as TransactionType,categoryId:""})}>{TX_TYPES.map(t=><option value={t.value} key={t.value}>{t.label}</option>)}</select></FormField><FormField label="Date"><input className={inputClass} type="date" required value={draft.date} onChange={e=>{const date=e.target.value;const rate=rateForDate(state,draft.currency,state.reportingCurrency,date);update({date,fxRate:rate===null?"":String(rate)})}}/></FormField></div>
          <FormField label="Description"><input className={inputClass} required maxLength={160} value={draft.description} onChange={e=>update({description:e.target.value})} placeholder="e.g. E-Pen monthly subscription"/></FormField>
          <div className="grid gap-4 sm:grid-cols-3"><FormField label="Amount"><input type="text" inputMode="decimal" className={inputClass} value={draft.amount} onChange={e=>update({amount:e.target.value})} placeholder="0.00" required/></FormField><FormField label="Original currency"><select className={inputClass} value={draft.currency} onChange={e=>{const code=e.target.value;const rate=rateForDate(state,code,state.reportingCurrency,draft.date);update({currency:code,fxRate:rate===null?"":String(rate)})}}>{state.currencies.map(c=><option key={c.code} value={c.code}>{c.code}</option>)}</select></FormField><FormField label="FX to LKR"><input className={inputClass} type="number" step="any" min="0.000001" required disabled={draft.currency===state.reportingCurrency} value={draft.fxRate} onChange={e=>update({fxRate:e.target.value})}/></FormField></div>
          <p className="mt-1 text-[11px] text-muted-foreground">FX is selected from recorded rates at or before the entry date. If blank, enter a verified manual rate; future rates are never assumed.</p>
          <div className="grid gap-4 sm:grid-cols-2"><FormField label="Business unit"><select className={inputClass} value={draft.businessUnitId} onChange={e=>update({businessUnitId:e.target.value})}>{state.businessUnits.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></FormField><FormField label="Product (optional)"><select className={inputClass} value={draft.productId} onChange={e=>update({productId:e.target.value,projectId:"",businessUnitId:e.target.value?"bu-products":draft.businessUnitId})}><option value="">Not linked</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField></div>
          <div className="grid gap-4 sm:grid-cols-2"><FormField label="Category"><select className={inputClass} value={draft.categoryId} onChange={e=>update({categoryId:e.target.value})}><option value="">Uncategorised</option>{state.categories.filter(c=>c.kind===(draft.type==="expense"?"expense":"income")).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></FormField><FormField label="Payment status"><select className={inputClass} value={draft.status} onChange={e=>update({status:e.target.value as PaymentStatus})}>{PAYMENT_STATUS.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></FormField></div>
          <div className="grid gap-4 sm:grid-cols-2"><FormField label="Account"><select className={inputClass} value={draft.accountId} onChange={e=>update({accountId:e.target.value})}>{state.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></FormField><FormField label="Payment method"><select className={inputClass} value={draft.paymentMethod} onChange={e=>update({paymentMethod:e.target.value as Transaction["paymentMethod"]})}>{PAYMENT_METHODS.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></FormField></div>
          <FormField label="Studio project (optional)"><select className={inputClass} value={draft.projectId} onChange={e=>update({projectId:e.target.value,productId:"",businessUnitId:e.target.value?"bu-studio":draft.businessUnitId})}><option value="">Not linked</option>{state.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
          {draft.type==="adjustment"&&<FormField label="Adjustment direction"><select className={inputClass} value={draft.direction} onChange={e=>update({direction:e.target.value as "in"|"out"})}><option value="in">Cash increase</option><option value="out">Cash decrease</option></select></FormField>}
          {draft.type==="transfer"&&<FormField label="Receiving account"><select className={inputClass} value={draft.toAccountId} onChange={e=>update({toAccountId:e.target.value})}><option value="">Select destination</option>{state.accounts.filter(a=>a.id!==draft.accountId).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></FormField>}
          <div className="grid gap-4 sm:grid-cols-2"><FormField label="Reference (optional)"><input className={inputClass} value={draft.reference} onChange={e=>update({reference:e.target.value})}/></FormField><FormField label="Notes (optional)"><input className={inputClass} value={draft.notes} onChange={e=>update({notes:e.target.value})}/></FormField></div>
          <p className="rounded-xl border border-gold/20 bg-gold/[.06] p-3 text-[11px] leading-relaxed text-muted-foreground">Demo only. Entries are saved in this browser's local storage, not an authenticated database. Don't enter real financial information. Exchange rates are manual samples.</p>
          {error&&<p role="alert" className="text-xs text-negative">{error}</p>}
          <div className="flex justify-end gap-2"><button type="button" onClick={()=>setDraft(null)} className={buttonSecondary}>Cancel</button><button type="submit" className={buttonPrimary}><Receipt size={15}/> Save demo entry</button></div>
        </form>
      </div>
    </div>}
    {confirmDelete&&<div className="fixed inset-0 z-[80] grid place-items-center bg-[#020B18]/75 p-4"><div role="alertdialog" aria-modal="true" aria-labelledby="delete-title" className="w-full max-w-sm rounded-2xl border border-border bg-card p-6"><h2 id="delete-title" className="font-semibold">Delete this demo transaction?</h2><p className="mt-2 text-xs text-muted-foreground">The ledger and all summary charts will update. This cannot be undone.</p><div className="mt-5 flex justify-end gap-2"><button className={buttonSecondary} onClick={()=>setConfirmDelete(null)}>Cancel</button><button className="inline-flex h-10 items-center gap-2 rounded-xl bg-negative px-4 text-xs font-semibold text-white" onClick={()=>{hq.remove("transactions",confirmDelete);setConfirmDelete(null)}}><Trash2 size={14}/> Delete</button></div></div></div>}
  </div>;
}
