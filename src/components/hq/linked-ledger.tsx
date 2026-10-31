import { useState, type FormEvent } from "react";
import { ArrowRightLeft, Pencil, Plus, Receipt, X } from "lucide-react";
import { currentRate, rateForDate } from "@/lib/hq/calc";
import { fmtDate, todayISO } from "@/lib/hq/dates";
import { formatMoney, parseAmountToMinor } from "@/lib/hq/money";
import { validDate } from "@/lib/hq/portfolio";
import { hq } from "@/lib/hq/store";
import type { HQState, PaymentMethod, PaymentStatus, Transaction, TransactionType } from "@/lib/hq/types";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, Status, buttonPrimary, buttonSecondary } from "./shared";

type Context = {kind:"product"|"project";id:string};
type Draft={
 id?:string; createdAt?:string;type:"income"|"expense"|"refund";date:string;amount:string;currency:string;
 fxRate:string;accountId:string;categoryId:string;status:PaymentStatus;paymentMethod:PaymentMethod;
 description:string;reference:string;notes:string;
};
const typeOptions=["income","expense","refund"] as const;
function makeDraft(state:HQState,t?:Transaction):Draft {
 return t?{
  id:t.id,createdAt:t.createdAt,type:t.type==="refund"?"refund":t.type==="expense"?"expense":"income",
  date:t.date,amount:(t.amountMinor/100).toFixed(2),currency:t.currency,fxRate:String(t.fxRate),accountId:t.accountId,
  categoryId:t.categoryId??"",status:t.status,paymentMethod:t.paymentMethod,description:t.description,reference:t.reference??"",notes:t.notes??"",
 }:{
  type:"income",date:todayISO(),amount:"",currency:state.reportingCurrency,fxRate:"1",accountId:state.accounts[0]?.id??"",
  categoryId:"",status:"pending",paymentMethod:"bank_transfer",description:"",reference:"",notes:""
 };
}
export function LinkedLedger({state,context}:{state:HQState;context:Context}) {
 const [draft,setDraft]=useState<Draft|null>(null);
 const [error,setError]=useState("");
 const records=state.transactions.filter(t=>context.kind==="product"?t.productId===context.id:t.projectId===context.id)
    .sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
 const inPeriod=records.filter(t=>t.date>=state.ui.dateRange.from&&t.date<=state.ui.dateRange.to);
 const paid=inPeriod.filter(t=>t.type==="income"&&t.status==="paid").reduce((a,t)=>a+t.reportingAmountMinor,0);
 const overdue=inPeriod.filter(t=>t.type==="income"&&["pending","overdue"].includes(t.status)).reduce((a,t)=>a+t.reportingAmountMinor,0);
 const selected=state.accounts.find(a=>a.id===draft?.accountId);
 const accountCurrencies=state.currencies.map(c=>c.code);
 const linkedUnit=context.kind==="product"?"bu-products":"bu-studio";
 const categoryKind=draft?.type==="expense"?"expense":"income";
 function rateOnDate(code:string,date:string){return rateForDate(state,code,state.reportingCurrency,date);}
 function submit(e:FormEvent) {
  e.preventDefault();if(!draft)return;
  const amount=parseAmountToMinor(draft.amount);const rate=draft.currency===state.reportingCurrency?1:Number(draft.fxRate);
  if(!amount||!Number.isSafeInteger(amount)||amount<0){setError("Enter a valid positive amount.");return;}
  if(!validDate(draft.date)){setError("Choose a valid date.");return;}
  if(!Number.isFinite(rate)||rate<=0||rate>1_000_000||!Number.isSafeInteger(Math.round(amount*rate))){setError("Enter a valid historical exchange rate and safe amount.");return;}
  if(!draft.description.trim()){setError("Description is required.");return;}
  if(!state.accounts.some(a=>a.id===draft.accountId)||!accountCurrencies.includes(draft.currency)){setError("Select a valid account and currency.");return;}
  const selectedCategory=state.categories.find(c=>c.id===draft.categoryId);
  if(draft.categoryId&&(!selectedCategory||selectedCategory.kind!==categoryKind)){setError("Choose a category matching entry type.");return;}
  if(draft.reference.trim()&&state.transactions.some(t=>t.id!==draft.id&&t.reference?.trim().toLowerCase()===draft.reference.trim().toLowerCase())){setError("Reference number already exists in the ledger.");return;}
  const existing=state.transactions.find(t=>t.id===draft.id);
  if(existing&&(existing.type==="transfer"||existing.type==="founder_contribution"||existing.type==="founder_withdrawal"||existing.type==="adjustment")){setError("Edit this record from the central Finance ledger.");return;}
  hq.saveTransaction({
   ...(draft.id?{id:draft.id}:{}),...(draft.createdAt?{createdAt:draft.createdAt}:{}),
   type:draft.type,date:draft.date,amountMinor:amount,currency:draft.currency,fxRate:rate,
   status:draft.status,businessUnitId:linkedUnit,
   ...(context.kind==="product"?{productId:context.id}:{projectId:context.id}),
   categoryId:draft.categoryId||undefined,accountId:draft.accountId,paymentMethod:draft.paymentMethod,
   description:draft.description.trim(),reference:draft.reference.trim()||undefined,notes:draft.notes.trim()||undefined,
   tags:existing?.tags??[],
  });
  setDraft(null);setError("");
 }
 const moneyColor=(t:Transaction)=>t.type==="income"?"text-positive":t.type==="expense"?"text-negative":"text-gold";
 return <Card className="p-5 sm:p-6">
  <CardTitle title="Linked finance ledger" subtitle="Income, expenses and refunds tracked here also appear in company Finance — never duplicated."
   action={<button className={buttonPrimary+" !h-9"} onClick={()=>{setDraft(makeDraft(state));setError("")}}><Plus size={15}/> Record entry</button>}/>
  <div className="mt-4 flex flex-wrap gap-4 text-xs"><span className="text-muted-foreground">Paid receipts: <strong className="text-positive">{displayMoney(state,paid,true)}</strong></span>
   <span className="text-muted-foreground">Pending / overdue: <strong className="text-gold">{displayMoney(state,overdue,true)}</strong></span></div>
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[490px] text-left text-xs">
   <thead className="border-y border-border/60 text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="py-3 pr-3">Entry</th><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Status</th><th className="py-3 text-right">Amount</th><th className="py-3 text-right">Edit</th></tr></thead>
   <tbody className="divide-y divide-border/60">{records.slice(0,30).map(t=><tr key={t.id}>
    <td className="py-3 pr-3"><span className="block max-w-[210px] truncate font-medium">{t.description}</span><span className="mt-1 block text-[10px] text-muted-foreground">{t.type.replaceAll("_"," ")} · {t.currency} · {t.reference||"No reference"}</span></td>
    <td className="py-3 pr-3 text-muted-foreground">{fmtDate(t.date)}</td><td className="py-3 pr-3"><select aria-label={"Status for "+t.description} className="rounded-lg border border-border bg-background/60 px-2 py-1 text-[11px]" value={t.status} onChange={e=>hq.upsert("transactions",{...t,status:e.target.value as PaymentStatus})}><option value="paid">Paid</option><option value="pending">Pending</option><option value="overdue">Overdue</option><option value="cancelled">Cancelled</option></select></td>
    <td className={"py-3 text-right font-semibold "+moneyColor(t)}>{t.type==="expense"?"−":t.type==="income"?"+":""}{formatMoney(t.amountMinor,t.currency)}</td>
    <td className="py-3 text-right"><button aria-label={"Edit "+t.description} className="p-1.5 text-muted-foreground hover:text-gold" onClick={()=>{setDraft(makeDraft(state,t));setError("")}}><Pencil size={14}/></button></td>
   </tr>)}</tbody>
  </table>{!records.length&&<div className="p-6"><Empty title="No linked entries" detail="Use Record entry to add fictional income or expenses for this product or project."/></div>}
  </div>
  {records.length>30&&<p className="mt-3 text-[11px] text-muted-foreground">Showing newest 30 records. Full history and deletion are available in Finance.</p>}
  {draft&&<div className="mt-5 space-y-4 rounded-xl border border-gold/25 bg-background/30 p-4 sm:p-5">
   <div className="flex items-center justify-between gap-2"><div><p className="text-xs font-semibold">{draft.id?"Edit linked entry":"Record linked transaction"}</p><p className="mt-1 text-[11px] text-muted-foreground">Demo only — recorded once in the central ledger.</p></div><button type="button" aria-label="Close transaction editor" onClick={()=>setDraft(null)}><X size={17}/></button></div>
   <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
    <FormField label="Type"><select className={inputClass} value={draft.type} onChange={e=>setDraft({...draft,type:e.target.value as Draft["type"],categoryId:""})}>{typeOptions.map(t=><option key={t} value={t}>{t[0]?.toUpperCase()+t.slice(1)}</option>)}</select></FormField>
    <FormField label="Payment status"><select className={inputClass} value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as PaymentStatus})}><option value="paid">Paid</option><option value="pending">Pending</option><option value="overdue">Overdue</option><option value="cancelled">Cancelled</option></select></FormField>
    <FormField label="Amount"><input required inputMode="decimal" className={inputClass} value={draft.amount} onChange={e=>setDraft({...draft,amount:e.target.value})} placeholder="0.00"/></FormField>
    <FormField label="Currency"><select className={inputClass} value={draft.currency} onChange={e=>{const currency=e.target.value;setDraft({...draft,currency,fxRate:String(rateOnDate(currency,draft.date)??"")})}}>{state.currencies.map(c=><option key={c.code} value={c.code}>{c.code}</option>)}</select></FormField>
    <FormField label="Date"><input required type="date" className={inputClass} value={draft.date} onChange={e=>{const date=e.target.value;setDraft({...draft,date,fxRate:String(rateOnDate(draft.currency,date)??"")})}}/></FormField>
    <FormField label={"Historical FX to "+state.reportingCurrency}><input required type="number" min="0.000001" step="any" className={inputClass} disabled={draft.currency===state.reportingCurrency} value={draft.fxRate} onChange={e=>setDraft({...draft,fxRate:e.target.value})}/></FormField>
    <div className="sm:col-span-2"><FormField label="Description"><input required maxLength={180} className={inputClass} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></FormField></div>
    <FormField label="Account"><select className={inputClass} value={draft.accountId} onChange={e=>setDraft({...draft,accountId:e.target.value})}>{state.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></FormField>
    <FormField label="Payment method"><select className={inputClass} value={draft.paymentMethod} onChange={e=>setDraft({...draft,paymentMethod:e.target.value as PaymentMethod})}><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="cash">Cash</option><option value="online_gateway">Online gateway</option><option value="cheque">Cheque</option><option value="other">Other</option></select></FormField>
    <FormField label="Category"><select className={inputClass} value={draft.categoryId} onChange={e=>setDraft({...draft,categoryId:e.target.value})}><option value="">Uncategorised</option>{state.categories.filter(c=>c.kind===categoryKind).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></FormField>
    <FormField label="Reference"><input className={inputClass} value={draft.reference} onChange={e=>setDraft({...draft,reference:e.target.value})}/></FormField>
    <div className="sm:col-span-2"><FormField label="Notes"><textarea rows={2} className={inputClass+" !h-auto py-2"} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></FormField></div>
    <p className="text-[11px] text-muted-foreground sm:col-span-2">Linked to {context.kind==="product"?"this product":"this Studio project"}. This is a fictional demo, not secure financial storage.</p>
    {error&&<p role="alert" className="text-xs text-negative sm:col-span-2">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2 sm:col-span-2"><button className={buttonSecondary} type="button" onClick={()=>setDraft(null)}>Cancel</button><button className={buttonPrimary} type="submit"><Receipt size={15}/> Save linked entry</button></div>
   </form>
  </div>}
 </Card>;
}
