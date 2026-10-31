import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { todayISO } from "@/lib/hq/dates";
import { convertMinor, formatMoney, parseAmountToMinor } from "@/lib/hq/money";
import { currentRate, rateForDate } from "@/lib/hq/calc";
import { hq, newId } from "@/lib/hq/store";
import type { Category, CategoryKind, CurrencyRate, HQState } from "@/lib/hq/types";
import { Card, CardTitle, FormField, inputClass, buttonPrimary, buttonSecondary } from "./shared";

type CategoryDraft={id?:string;name:string;kind:CategoryKind;color:number};
type RateDraft={id?:string;base:string;quote:string;rate:string;rateDate:string;note:string};
const cleanDate=(s:string)=>{const d=new Date(s+"T12:00:00Z");return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;};

export function CategoryManager({state}:{state:HQState}) {
 const [editing,setEditing]=useState<CategoryDraft|null>(null);
 const [error,setError]=useState("");
 const [deleting,setDeleting]=useState<string|null>(null);
 const used=(id:string)=>state.transactions.some(t=>t.categoryId===id)||state.recurring.some(r=>r.categoryId===id)||state.budgets.some(b=>b.categoryId===id);
 const submit=(e:FormEvent)=>{
  e.preventDefault();
  if(!editing)return;
  const name=editing.name.trim();
  if(!name || name.length>70){setError("Category name must be 1–70 characters.");return;}
  if(state.categories.some(c=>c.id!==editing.id&&c.kind===editing.kind&&c.name.toLowerCase()===name.toLowerCase())){setError("This category already exists in that type.");return;}
  const previous=state.categories.find(c=>c.id===editing.id);
  if(previous && previous.kind!==editing.kind && used(previous.id)){setError("A category used by transactions, budgets or recurring rules cannot change its type.");return;}
  const data:Category={id:editing.id??newId("cat"),name,kind:editing.kind,color:editing.color};
  hq.upsert("categories",data);
  setEditing(null);setError("");
 };
 return <Card className="p-5 sm:p-6">
   <CardTitle title="Income & expense categories" subtitle="Custom categories for grouping ledger entries and monthly budgets." action={<button className={buttonPrimary} onClick={()=>{setEditing({name:"",kind:"expense",color:1});setError("")}}><Plus size={14}/> Add category</button>}/>
   <div className="mt-5 grid gap-3 md:grid-cols-2">
     {(["income","expense"] as CategoryKind[]).map(kind=><div key={kind} className="rounded-xl border border-border/70 p-3">
       <p className="mb-2 px-1 text-xs font-semibold capitalize">{kind} categories</p>
       {state.categories.filter(c=>c.kind===kind).map(c=><div key={c.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-xs hover:bg-accent/40">
         <span>{c.name}</span><span className="flex gap-1">
           <button aria-label={"Edit "+c.name} className="rounded p-1.5 text-muted-foreground hover:text-gold" onClick={()=>{setEditing({...c});setError("")}}><Pencil size={14}/></button>
           <button aria-label={"Delete "+c.name} className="rounded p-1.5 text-muted-foreground hover:text-negative" onClick={()=>{if(used(c.id))setError("Cannot delete a category referenced by transactions, budgets or recurring rules.");else{setDeleting(c.id);setError("");}}}><Trash2 size={14}/></button>
         </span>
       </div>)}
     </div>)}
   </div>
   {error&&<p role="alert" className="mt-3 text-xs text-negative">{error}</p>}
   {editing&&<form onSubmit={submit} className="mt-4 grid gap-3 rounded-xl border border-gold/20 bg-background/30 p-4 sm:grid-cols-[1fr_140px_auto]">
     <FormField label="Category name"><input required maxLength={70} className={inputClass} value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})}/></FormField>
     <FormField label="Type"><select className={inputClass} value={editing.kind} onChange={e=>setEditing({...editing,kind:e.target.value as CategoryKind})}><option value="income">Income</option><option value="expense">Expense</option></select></FormField>
     <div className="flex items-end gap-2"><button type="button" className={buttonSecondary} onClick={()=>{setEditing(null);setError("")}}>Cancel</button><button type="submit" className={buttonPrimary}>Save</button></div>
   </form>}
   {deleting&&<div role="alertdialog" aria-modal="true" aria-label="Confirm category deletion" className="mt-4 rounded-xl border border-negative/25 bg-negative/5 p-4 text-xs">
     <p>Delete unused category? This action cannot be undone.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setDeleting(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove("categories",deleting);setDeleting(null)}}>Delete</button></div>
   </div>}
 </Card>;
}

export function ExchangeRateManager({state}:{state:HQState}) {
 const [editing,setEditing]=useState<RateDraft|null>(null);
 const [error,setError]=useState("");
 const [deleteId,setDeleteId]=useState<string|null>(null);
 const [convertAmount,setConvertAmount]=useState("100");
 const [convertDate,setConvertDate]=useState(todayISO());
 const [convertDirection,setConvertDirection]=useState<"USD-LKR"|"LKR-USD">("USD-LKR");
 const currencies=state.currencies.map(c=>c.code);
 const begin=():RateDraft=>({base:state.reportingCurrency==="USD"?"LKR":"USD",quote:state.reportingCurrency,rate:"",rateDate:todayISO(),note:"Manual rate for demo reporting"});
 const submit=(e:FormEvent)=>{
   e.preventDefault();if(!editing)return;
   const rate=Number(editing.rate);
   if(!currencies.includes(editing.base)||!currencies.includes(editing.quote)||editing.base===editing.quote){setError("Choose two different supported currencies.");return;}
   if(!cleanDate(editing.rateDate)){setError("Enter a valid rate date.");return;}
   if(!Number.isFinite(rate)||rate<=0||rate>1_000_000){setError("Enter a finite positive FX rate.");return;}
   const existing=state.rates.find(x=>x.id!==editing.id&&x.base===editing.base&&x.quote===editing.quote&&x.rateDate===editing.rateDate);
   if(existing){setError("A rate already exists for this currency pair and date. Edit that entry instead.");return;}
   const entry:CurrencyRate={
     id:editing.id??newId("fx"),base:editing.base,quote:editing.quote,rate,rateDate:editing.rateDate,
     source:"manual",note:editing.note.trim()||undefined
   };
   hq.upsert("rates",entry);setEditing(null);setError("");
 };
 const rates=[...state.rates].sort((a,b)=>b.rateDate.localeCompare(a.rateDate)).slice(0,50);
 const latestUSD=currentRate(state,"USD","LKR");
 const effective=rateForDate(state,"USD","LKR",todayISO());
 const conversionBase=convertDirection==="USD-LKR"?"USD":"LKR";
 const conversionQuote=convertDirection==="USD-LKR"?"LKR":"USD";
 const conversionRate=rateForDate(state,conversionBase,conversionQuote,convertDate);
 const sourceMinor=parseAmountToMinor(convertAmount);
 const convertedMinor=sourceMinor!==null&&sourceMinor>=0&&conversionRate!==null&&Number.isSafeInteger(convertMinor(sourceMinor,conversionRate))?convertMinor(sourceMinor,conversionRate):null;
 return <Card className="p-5 sm:p-6">
   <CardTitle title="USD / LKR exchange-rate history" subtitle="Manual rates only. Each saved transaction retains its own historical conversion." action={<button className={buttonPrimary} onClick={()=>{setEditing(begin());setError("")}}><Plus size={14}/> Add rate</button>}/>
   <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/20 bg-gold/[.05] p-4">
     <div><p className="text-xs font-medium">Latest recorded USD → LKR</p><p className="mt-1 text-2xl font-semibold text-gold">{Number(latestUSD).toFixed(4)} LKR</p></div>
     <p className="max-w-sm text-[11px] leading-relaxed text-muted-foreground">Reference rate applicable today: {effective?.toFixed(4)??"not available"}. Values are not live provider quotes. Past transaction conversions never change when rates are edited.</p>
   </div>
   <div className="mt-4 grid gap-3 rounded-xl border border-border/70 bg-background/40 p-4 md:grid-cols-3">
     <FormField label="Conversion amount"><input className={inputClass} inputMode="decimal" aria-label="Currency conversion amount" value={convertAmount} onChange={e=>setConvertAmount(e.target.value)}/></FormField>
     <FormField label="Direction"><select className={inputClass} value={convertDirection} onChange={e=>setConvertDirection(e.target.value as "USD-LKR"|"LKR-USD")}><option value="USD-LKR">USD → LKR</option><option value="LKR-USD">LKR → USD</option></select></FormField>
     <FormField label="Historical rate date"><input className={inputClass} type="date" value={convertDate} onChange={e=>setConvertDate(e.target.value)}/></FormField>
     <div className="md:col-span-3"><p className="text-[11px] text-muted-foreground">Rate: {conversionRate===null?"No recorded rate on or before this date":conversionRate.toLocaleString("en-US",{maximumFractionDigits:8})}</p><p className="mt-1 text-xl font-semibold text-gold">{convertedMinor===null?"—":formatMoney(convertedMinor,conversionQuote)}</p><p className="mt-1 text-[10px] text-muted-foreground">Reference-only demo conversion; not a live bank quote or money transfer.</p></div>
   </div>
   <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-border/70">
     <table className="w-full min-w-[420px] text-left text-xs">
       <thead className="bg-background/50 text-[10px] text-muted-foreground"><tr><th className="px-3 py-3">Date</th><th className="px-3 py-3">Pair</th><th className="px-3 py-3 text-right">Rate</th><th className="px-3 py-3 text-right">Actions</th></tr></thead>
       <tbody className="divide-y divide-border/50">{rates.map(r=><tr key={r.id}><td className="px-3 py-2.5">{r.rateDate}</td><td className="px-3 py-2.5">{r.base}/{r.quote}</td><td className="px-3 py-2.5 text-right font-semibold">{r.rate.toLocaleString("en-US",{maximumFractionDigits:6})}</td><td className="px-3 py-2 text-right"><button className="mr-2 text-muted-foreground hover:text-gold" onClick={()=>{setEditing({id:r.id,base:r.base,quote:r.quote,rate:String(r.rate),rateDate:r.rateDate,note:r.note??""});setError("")}} aria-label={"Edit rate "+r.id}><Pencil size={14}/></button><button className="text-muted-foreground hover:text-negative" onClick={()=>setDeleteId(r.id)} aria-label={"Delete rate "+r.id}><Trash2 size={14}/></button></td></tr>)}</tbody>
     </table>
   </div>
   {state.rates.length>50&&<p className="mt-2 text-[11px] text-muted-foreground">Displaying 50 newest rates.</p>}
   {error&&<p role="alert" className="mt-3 text-xs text-negative">{error}</p>}
   {editing&&<form onSubmit={submit} className="mt-4 grid gap-3 rounded-xl border border-gold/20 bg-background/30 p-4 sm:grid-cols-2">
     <FormField label="Base currency"><select className={inputClass} value={editing.base} onChange={e=>setEditing({...editing,base:e.target.value})}>{currencies.map(code=><option key={code}>{code}</option>)}</select></FormField>
     <FormField label="Quote currency"><select className={inputClass} value={editing.quote} onChange={e=>setEditing({...editing,quote:e.target.value})}>{currencies.map(code=><option key={code}>{code}</option>)}</select></FormField>
     <FormField label="Rate (quote per base)"><input className={inputClass} type="number" min="0.000001" max="1000000" step="any" required value={editing.rate} onChange={e=>setEditing({...editing,rate:e.target.value})}/></FormField>
     <FormField label="Rate date"><input className={inputClass} type="date" required value={editing.rateDate} onChange={e=>setEditing({...editing,rateDate:e.target.value})}/></FormField>
     <div className="sm:col-span-2"><FormField label="Source / note"><input className={inputClass} maxLength={200} value={editing.note} onChange={e=>setEditing({...editing,note:e.target.value})}/></FormField></div>
     <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={buttonSecondary} onClick={()=>{setEditing(null);setError("")}}>Cancel</button><button className={buttonPrimary} type="submit">Save sample rate</button></div>
   </form>}
   {deleteId&&<div role="alertdialog" aria-modal="true" aria-label="Confirm FX rate deletion" className="mt-4 rounded-xl border border-negative/25 bg-negative/5 p-4 text-xs">
    <p>Delete rate history entry? Previously recorded transaction amounts will stay unchanged. Future draft estimates may differ.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setDeleteId(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove("rates",deleteId);setDeleteId(null)}}>Delete</button></div>
   </div>}
 </Card>;
}
