import { useMemo, useState, type FormEvent } from "react";
import { Download, Pencil, Plus, Trash2, X } from "lucide-react";
import { currentRate, latestValuation, rateForDate, scenarioEstimate } from "@/lib/hq/calc";
import { validDate } from "@/lib/hq/portfolio";
import { todayISO, fmtDate } from "@/lib/hq/dates";
import { formatMoney, minorToInput, parseAmountToMinor } from "@/lib/hq/money";
import { downloadCSV } from "@/lib/hq/csv";
import { hq, newId } from "@/lib/hq/store";
import type { Confidence, HQState, ScenarioAssumptions, ValuationMode, ValuationSnapshot, ValuationSubject } from "@/lib/hq/types";
import { BIChart } from "./bi-chart";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, PageTitle, buttonPrimary, buttonSecondary } from "./shared";

type ValDraft={
 id?:string;subjectType:ValuationSubject;subjectId:string;date:string;mode:ValuationMode;currency:string;amount:string;fxRate:string;
 method:string;assumptions:string;confidence:Confidence;notes:string;
 annualRevenue:string;multiple:string;margin:string;growth:string;discount:string;
};
const defaultDraft=(state:HQState):ValDraft=>({subjectType:"company",subjectId:"",date:todayISO(),mode:"manual",currency:state.reportingCurrency,
 amount:"",fxRate:"1",method:"Founder estimate",assumptions:"",confidence:"low",notes:"",
 annualRevenue:"0",multiple:"3",margin:"20",growth:"0",discount:"30"});
function fromSnapshot(state:HQState,v:ValuationSnapshot):ValDraft {
 const d=defaultDraft(state);
 return {...d,id:v.id,subjectType:v.subjectType,subjectId:v.subjectId??"",date:v.date,mode:v.mode,currency:v.currency,
  amount:minorToInput(v.amountMinor),fxRate:String(v.fxRate),method:v.method,assumptions:v.assumptions,
  confidence:v.confidence,notes:v.notes??"",annualRevenue:minorToInput(v.scenario?.annualRevenueMinor??0),
  multiple:String(v.scenario?.revenueMultiple??3),margin:String(v.scenario?.profitMarginPct??20),
  growth:String(v.scenario?.growthPct??0),discount:String(v.scenario?.riskDiscountPct??30)};
}
function assumptionsOf(d:ValDraft):ScenarioAssumptions|null {
 const annualRevenueMinor=parseAmountToMinor(d.annualRevenue);
 const revenueMultiple=Number(d.multiple), profitMarginPct=Number(d.margin), growthPct=Number(d.growth), riskDiscountPct=Number(d.discount);
 if(annualRevenueMinor===null||!Number.isSafeInteger(annualRevenueMinor)||annualRevenueMinor<0
  ||!Number.isFinite(revenueMultiple)||revenueMultiple<0||revenueMultiple>30
  ||!Number.isFinite(profitMarginPct)||profitMarginPct< -100||profitMarginPct>100
  ||!Number.isFinite(growthPct)||growthPct< -100||growthPct>1000
  ||!Number.isFinite(riskDiscountPct)||riskDiscountPct<0||riskDiscountPct>100)return null;
 return {annualRevenueMinor,revenueMultiple,profitMarginPct,growthPct,riskDiscountPct};
}
const note="All values shown are self-entered internal planning estimates, never certified valuations or actual offers from investors.";
export function ValuationStudio({state}:{state:HQState}) {
 const [draft,setDraft]=useState<ValDraft|null>(null);
 const [error,setError]=useState("");
 const [deleteId,setDeleteId]=useState<string|null>(null);
 const [subject,setSubject]=useState<"company"|"product"|"studio">("company");
 const [selectedProduct,setSelectedProduct]=useState("");
 const company=latestValuation(state,"company");
 const all=[...state.valuations].sort((a,b)=>b.date.localeCompare(a.date));
 const filtered=all.filter(v=>v.subjectType===subject &&(subject!=="product"||!selectedProduct||v.subjectId===selectedProduct));
 const scenario=draft?.mode==="scenario"?assumptionsOf(draft):null;
 const estimate=scenario?scenarioEstimate(scenario):null;
 const chart=useMemo(()=>({
   id:"valuation-chart",name:subject==="product"?"Product estimates":"Company valuation history",source:"valuations" as const,
   metric:"valuation" as const,dimension:subject==="product"?"product" as const:"time" as const,chartType:subject==="product"?"bar" as const:"line" as const,
   grouping:"month" as const,dateRange:"all" as const,currency:state.ui.displayCurrency,filters:{productId:selectedProduct||undefined},onDashboard:false,createdAt:"demo",
 }),[subject,selectedProduct,state.ui.displayCurrency]);
 const save=(e:FormEvent)=>{e.preventDefault();if(!draft)return;
  if(!validDate(draft.date)||draft.date>todayISO()){setError("Enter a valid recorded date (not in the future).");return;}
  if(draft.subjectType==="product"&&!state.products.some(p=>p.id===draft.subjectId)){setError("Select a product for product valuations.");return;}
  if(!draft.method.trim()||!draft.assumptions.trim()){setError("Document the estimation method and assumptions.");return;}
  if(draft.method.length>150||draft.assumptions.length>800||draft.notes.length>1200){setError("Shorten the method/assumptions/notes.");return;}
  let amountMinor:number, currency:string,fxRate:number,reportingAmountMinor:number;
  const mode=draft.mode;
  if(mode==="scenario") {
   const assumptions=assumptionsOf(draft);
   if(!assumptions){setError("Check annual revenue, multiple, margin, growth and risk bounds.");return;}
   const outcome=scenarioEstimate(assumptions);
   if(!Number.isSafeInteger(outcome.value)||outcome.value<0){setError("Scenario value is too large to store safely.");return;}
   amountMinor=outcome.value;reportingAmountMinor=outcome.value;currency=state.reportingCurrency;fxRate=1;
  } else {
   const amount=parseAmountToMinor(draft.amount);
   const rate=draft.currency===state.reportingCurrency?1:Number(draft.fxRate);
   if(amount===null||amount<0||!Number.isSafeInteger(amount)||!state.currencies.some(c=>c.code===draft.currency)
     ||!Number.isFinite(rate)||rate<=0||rate>1_000_000||!Number.isSafeInteger(Math.round(amount*rate))){
    setError("Enter a valid nonnegative amount, currency and historical conversion.");return;
   }
   amountMinor=amount;currency=draft.currency;fxRate=rate;reportingAmountMinor=Math.round(amount*rate);
  }
  const previous=state.valuations.find(v=>v.id===draft.id);
  const snapshot:ValuationSnapshot={
   id:previous?.id??newId("valuation"),subjectType:draft.subjectType,subjectId:draft.subjectType==="product"?draft.subjectId:undefined,
   date:draft.date,mode,amountMinor,currency,fxRate,reportingAmountMinor,
   method:draft.method.trim(),assumptions:draft.assumptions.trim(),confidence:draft.confidence,notes:draft.notes.trim()||undefined,
   scenario:mode==="scenario"?assumptionsOf(draft)??undefined:undefined,
  };
  hq.upsert("valuations",snapshot);setDraft(null);setError("");
 };
 const exportHistory=()=>downloadCSV("ryzova-hq-valuation-snapshots-demo.csv",filtered.map(v=>({
  subject:v.subjectType,product:v.subjectType==="product"?state.products.find(p=>p.id===v.subjectId)?.name??v.subjectId:"",date:v.date,
  amount_original_minor:v.amountMinor,currency:v.currency,rate_to_reporting:v.fxRate,reporting_minor:v.reportingAmountMinor,
  confidence:v.confidence,mode:v.mode,method:v.method,assumptions:v.assumptions,notes:v.notes??"",
  disclaimer:"Self-reported estimate / fictional demo",
 })));
 const changeCurrency=(currency:string)=>{if(!draft)return;const fx=rateForDate(state,currency,state.reportingCurrency,draft.date);setDraft({...draft,currency,fxRate:fx===null?"":String(fx)})};
 return <div>
  <PageTitle eyebrow="Strategy / Valuations" title="Valuations & scenarios" subtitle="Track a transparent history of your own assumptions; separate estimates from actual transactions and investor valuations."
   action={<div className="flex flex-wrap gap-2"><button className={buttonSecondary} onClick={exportHistory}><Download size={14}/> CSV</button><button className={buttonPrimary} onClick={()=>{setDraft(defaultDraft(state));setError("")}}><Plus size={15}/> Add estimate</button></div>}/>
  <div className="grid gap-4 lg:grid-cols-[.85fr_1.15fr]">
   <Card className="bg-gradient-to-br from-gold/10 via-card to-card p-6"><p className="text-xs text-muted-foreground">Latest self-reported company estimate</p>
    <p className="mt-3 text-3xl font-semibold">{company?displayMoney(state,company.reportingAmountMinor,true):"Not recorded"}</p>
    <p className="mt-2 text-xs text-muted-foreground">{company?company.method+" · "+fmtDate(company.date)+" · "+company.confidence+" confidence":"No company snapshot yet"}</p>
    <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">{note}</p>
   </Card>
   <Card className="p-6"><CardTitle title="How to interpret these estimates" subtitle="Use them for internal scenario planning, not as a financing certificate."/>
    <div className="mt-4 space-y-3 text-xs leading-relaxed text-muted-foreground">
     <p><strong className="text-foreground">Manual:</strong> enter a justified estimate with date, method, confidence and assumptions.</p>
     <p><strong className="text-foreground">Scenario:</strong> annual revenue × multiple × profitability factor × growth factor × (1 − risk discount). Displayed ±30% interval is illustrative, not a statistical confidence interval.</p>
     <p><strong className="text-foreground">Company value ≠ sum of product estimates.</strong> Overlapping users, expenses, IP and investor discounts make naive addition misleading.</p>
    </div>
   </Card>
  </div>
  <Card className="mt-4 p-5 sm:p-6"><CardTitle title="Valuation snapshots" subtitle="Compare historical self-entered estimates; missing months remain unfilled."/>
   <div className="mt-4 flex flex-wrap gap-2"><select className={inputClass+" !w-auto"} value={subject} onChange={e=>{setSubject(e.target.value as typeof subject);setSelectedProduct("")}} aria-label="Valuation subject"><option value="company">Company</option><option value="product">Products</option><option value="studio">Studio</option></select>
    {subject==="product"&&<select className={inputClass+" !w-auto"} value={selectedProduct} onChange={e=>setSelectedProduct(e.target.value)} aria-label="Valuation product"><option value="">All products</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
   </div>
   {subject!=="studio"&&<div className="mt-5"><BIChart state={state} configuration={chart} height={260}/></div>}
   <div className="mt-5 space-y-2">{filtered.map(v=><div key={v.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/30 p-3.5">
      <div className="min-w-0"><p className="text-xs font-semibold">{v.subjectType==="product"?state.products.find(p=>p.id===v.subjectId)?.name??"Product":v.subjectType==="studio"?"Ryzova Studio":"Ryzova"}</p>
       <p className="mt-1 text-[10px] text-muted-foreground">{fmtDate(v.date)} · {v.method} · {v.mode} · {v.confidence} confidence</p>
       <p className="mt-2 max-w-xl text-[11px] text-muted-foreground">{v.assumptions}</p>
      </div><div className="flex flex-wrap items-center gap-2"><p className="mr-3 text-sm font-semibold">{displayMoney(state,v.reportingAmountMinor,true)}</p>
       <button aria-label={"Edit estimate "+v.id} className="p-1.5 text-muted-foreground hover:text-gold" onClick={()=>{setDraft(fromSnapshot(state,v));setError("")}}><Pencil size={15}/></button>
       <button aria-label={"Delete estimate "+v.id} className="p-1.5 text-muted-foreground hover:text-negative" onClick={()=>setDeleteId(v.id)}><Trash2 size={15}/></button></div>
     </div>)}{!filtered.length&&<Empty title="No estimates for this selection" detail="Record a manual or scenario snapshot with explicit assumptions."/>}</div>
  </Card>
  {deleteId&&<div role="alertdialog" aria-modal="true" aria-label="Confirm estimate deletion" className="mt-3 rounded-xl border border-negative/30 bg-card p-4 text-xs"><p>Delete this estimate snapshot? Company financial transactions and other valuations are unaffected.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setDeleteId(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove("valuations",deleteId);setDeleteId(null)}}>Delete</button></div></div>}
  {draft&&<div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#020B18]/85 p-4"><div role="dialog" aria-modal="true" aria-labelledby="estimate-form-title" className="max-h-[94vh] w-full max-w-2xl overflow-auto rounded-[22px] border border-border bg-card p-5 sm:p-7">
    <div className="flex items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-gold">Internal valuation record</p><h3 id="estimate-form-title" className="mt-1 text-xl font-semibold">{draft.id?"Edit estimate":"New estimate"}</h3></div><button aria-label="Close valuation editor" onClick={()=>setDraft(null)}><X size={18}/></button></div>
    <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={save}>
     <FormField label="Subject"><select className={inputClass} value={draft.subjectType} onChange={e=>setDraft({...draft,subjectType:e.target.value as ValuationSubject,subjectId:""})}><option value="company">Ryzova company</option><option value="product">Individual product</option><option value="studio">Ryzova Studio</option></select></FormField>
     {draft.subjectType==="product"&&<FormField label="Product"><select className={inputClass} value={draft.subjectId} onChange={e=>setDraft({...draft,subjectId:e.target.value})}><option value="">Select product</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>}
     <FormField label="Date of estimate"><input className={inputClass} type="date" required value={draft.date} onChange={e=>{const date=e.target.value;setDraft({...draft,date,fxRate:draft.mode==="scenario"?"1":String(rateForDate(state,draft.currency,state.reportingCurrency,date)??"")})}}/></FormField>
     <FormField label="Estimation mode"><select className={inputClass} value={draft.mode} onChange={e=>setDraft({...draft,mode:e.target.value as ValuationMode,method:e.target.value==="scenario"?"Revenue multiple scenario":"Founder manual estimate"})}><option value="manual">Manual estimate</option><option value="scenario">Formula-based scenario</option></select></FormField>
     {draft.mode==="manual"?<>
      <FormField label="Estimated amount"><input required className={inputClass} inputMode="decimal" value={draft.amount} onChange={e=>setDraft({...draft,amount:e.target.value})}/></FormField>
      <FormField label="Currency"><select className={inputClass} value={draft.currency} onChange={e=>changeCurrency(e.target.value)}>{state.currencies.map(c=><option key={c.code}>{c.code}</option>)}</select></FormField>
      <FormField label={"Historical FX to "+state.reportingCurrency}><input required disabled={draft.currency===state.reportingCurrency} className={inputClass} type="number" min="0.000001" step="any" value={draft.fxRate} onChange={e=>setDraft({...draft,fxRate:e.target.value})}/></FormField>
     </>:<>
      <FormField label={"Annual revenue assumption ("+state.reportingCurrency+")"}><input className={inputClass} inputMode="decimal" value={draft.annualRevenue} onChange={e=>setDraft({...draft,annualRevenue:e.target.value})}/></FormField>
      <FormField label="Revenue multiple"><input className={inputClass} type="number" step="any" min={0} max={30} value={draft.multiple} onChange={e=>setDraft({...draft,multiple:e.target.value})}/></FormField>
      <FormField label="Profit margin (%)"><input className={inputClass} type="number" step="any" min={-100} max={100} value={draft.margin} onChange={e=>setDraft({...draft,margin:e.target.value})}/></FormField>
      <FormField label="Growth assumption (%)"><input className={inputClass} type="number" step="any" min={-100} max={1000} value={draft.growth} onChange={e=>setDraft({...draft,growth:e.target.value})}/></FormField>
      <FormField label="Risk discount (%)"><input className={inputClass} type="number" step="any" min={0} max={100} value={draft.discount} onChange={e=>setDraft({...draft,discount:e.target.value})}/></FormField>
      <div className="rounded-xl border border-gold/20 bg-gold/[.05] p-4 sm:col-span-2">
       <p className="text-[11px] text-muted-foreground">Illustrative scenario estimate</p><p className="mt-1 text-2xl font-semibold text-gold">{estimate?formatMoney(estimate.value,state.reportingCurrency):"Check assumptions"}</p>
       {estimate&&<p className="mt-1 text-xs text-muted-foreground">Indicative ±30% illustration: {formatMoney(estimate.low,state.reportingCurrency)} – {formatMoney(estimate.high,state.reportingCurrency)}. Not a statistical range.</p>}
      </div>
     </>}
     <FormField label="Confidence"><select className={inputClass} value={draft.confidence} onChange={e=>setDraft({...draft,confidence:e.target.value as Confidence})}><option value="low">Low / speculative</option><option value="medium">Medium / directional</option><option value="high">High / documented basis</option></select></FormField>
     <FormField label="Method / source"><input required className={inputClass} maxLength={150} value={draft.method} onChange={e=>setDraft({...draft,method:e.target.value})}/></FormField>
     <div className="sm:col-span-2"><FormField label="Assumptions and evidence"><textarea required rows={3} className={inputClass+" !h-auto py-2"} maxLength={800} value={draft.assumptions} onChange={e=>setDraft({...draft,assumptions:e.target.value})} placeholder="Why did you choose this value or multiple?"/></FormField></div>
     <div className="sm:col-span-2"><FormField label="Notes (optional)"><textarea rows={2} className={inputClass+" !h-auto py-2"} maxLength={1200} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></FormField></div>
     <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">{note}</p>
     {error&&<p role="alert" className="text-xs text-negative sm:col-span-2">{error}</p>}
     <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={buttonSecondary} onClick={()=>setDraft(null)}>Cancel</button><button className={buttonPrimary} type="submit">Save estimate</button></div>
    </form>
   </div></div>}
 </div>;
}
