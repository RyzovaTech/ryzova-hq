import { useMemo, useState, type FormEvent } from "react";
import { ArrowUpRight, Download, Pencil, Plus, Trash2, UsersRound, X } from "lucide-react";
import { BIChart } from "./bi-chart";
import { buildChart, chartSourceFor, growthScore } from "@/lib/hq/intelligence";
import { validDate } from "@/lib/hq/portfolio";
import { downloadCSV } from "@/lib/hq/csv";
import { formatNumber } from "@/lib/hq/money";
import { todayISO, fmtDate } from "@/lib/hq/dates";
import { hq, newId } from "@/lib/hq/store";
import type { ChartConfiguration, ChartMetric, HQState, ProductMetricSnapshot } from "@/lib/hq/types";
import { Card, CardTitle, Empty, FormField, inputClass, PageTitle, buttonPrimary, buttonSecondary } from "./shared";

type MetricDraft={id?:string|undefined;productId:string;date:string;totalUsers:string;dau:string;wau:string;mau:string;newRegistrations:string;paidUsers:string;freeUsers:string;retentionPct:string;churnPct:string};
const defaultDraft=(productId:string,m?:ProductMetricSnapshot):MetricDraft=>({
 id:m?.id,productId,date:m?.date??todayISO(),totalUsers:String(m?.totalUsers??0),dau:String(m?.dau??0),wau:String(m?.wau??0),mau:String(m?.mau??0),
 newRegistrations:String(m?.newRegistrations??0),paidUsers:String(m?.paidUsers??0),freeUsers:String(m?.freeUsers??0),
 retentionPct:m?.retentionPct===undefined?"":String(m.retentionPct),churnPct:m?.churnPct===undefined?"":String(m.churnPct),
});
const fields=["totalUsers","dau","wau","mau","newRegistrations","paidUsers","freeUsers"] as const;
const countLabels:{[K in typeof fields[number]]:string}={
 totalUsers:"Registered users",dau:"Daily active (DAU)",wau:"Weekly active (WAU)",mau:"Monthly active (MAU)",
 newRegistrations:"New registrations",paidUsers:"Paid users",freeUsers:"Free users",
};
const possibleMetrics:ChartMetric[]=["mau","total_users","paid_users","new_registrations","retention","churn"];
export function GrowthIntelligence({state,go}:{state:HQState;go:(p:string)=>void}){
 const [asOf,setAsOf]=useState(todayISO().slice(0,7));
 const [productFilter,setProductFilter]=useState("");
 const [metric,setMetric]=useState<ChartMetric>("mau");
 const [draft,setDraft]=useState<MetricDraft|null>(null);
 const [error,setError]=useState("");
 const [deleteId,setDeleteId]=useState<string|null>(null);
 const selectedYear=Number(asOf.slice(0,4));
 const selectedMonth=Number(asOf.slice(5,7));
 const cutoff=new Date(selectedYear,selectedMonth,0).getFullYear()+"-"+String(selectedMonth).padStart(2,"0")+"-"+String(new Date(selectedYear,selectedMonth,0).getDate()).padStart(2,"0");
 const scores=growthScore(state,cutoff).filter(x=>!productFilter||x.productId===productFilter);
 const totals={
  sumMAU:scores.reduce((sum,x)=>sum+(x.mau??0),0),
  sumPaid:scores.reduce((sum,x)=>sum+(x.paidUsers??0),0),
  sumNew:scores.reduce((sum,x)=>sum+(x.newRegistrations??0),0),
  coveredProducts:scores.filter(x=>x.date!==null).length,
  retentionCoverage:scores.filter(x=>x.retention!==null).length,
  churnCoverage:scores.filter(x=>x.churn!==null).length,
 };
 const chart:ChartConfiguration=useMemo(()=>({
   id:"growth-view",name:metric.toUpperCase()+" across recorded months",source:chartSourceFor(metric),metric,dimension:"time",grouping:"month",chartType:"area",
   dateRange:"custom",currency:state.ui.displayCurrency,filters:{productId:productFilter||undefined},onDashboard:false,createdAt:"demo",
 }),[metric,productFilter,state.ui.displayCurrency]);
 // Global date range is used for custom charts. The month below controls "as of" scorecards.
 const forChart:HQState=useMemo(()=>({...state,ui:{...state.ui,dateRange:{preset:"custom",from:(selectedMonth===12?selectedYear:selectedYear-1)+"-"+String(selectedMonth===12?1:selectedMonth+1).padStart(2,"0")+"-01",to:cutoff}}}),[state,asOf,cutoff]);
 const visibleSnapshots=state.metrics.filter(m=>m.period==="monthly"&&m.date<=cutoff&&(!productFilter||m.productId===productFilter))
   .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,32);
 function openNew() {
  if(!state.products.length)return;
  const id=productFilter||state.products[0]!.id;
  setDraft(defaultDraft(id));setError("");
 }
 function save(e:FormEvent){e.preventDefault();if(!draft)return;
  if(!state.products.some(p=>p.id===draft.productId)||!validDate(draft.date)){setError("Choose a valid product and calendar date.");return;}
  if(draft.date>todayISO()){setError("Future user snapshots must not be reported as measured activity.");return;}
  const vals=Object.fromEntries(fields.map(k=>[k,Number(draft[k])])) as Record<typeof fields[number],number>;
  if(fields.some(k=>!draft[k].trim()||!Number.isSafeInteger(vals[k])||vals[k]<0||vals[k]>1_000_000_000)){setError("User counts must be nonnegative whole numbers.");return;}
  if(vals.dau>vals.wau||vals.wau>vals.mau||vals.mau>vals.totalUsers){setError("Require DAU ≤ WAU ≤ MAU ≤ registered users.");return;}
  if(vals.paidUsers+vals.freeUsers>vals.totalUsers||vals.newRegistrations>vals.totalUsers){setError("Paid + free, and new registrations, must not exceed registered users.");return;}
  const retention=draft.retentionPct.trim()?Number(draft.retentionPct):undefined;
  const churn=draft.churnPct.trim()?Number(draft.churnPct):undefined;
  if([retention,churn].some(v=>v!==undefined&&(!Number.isFinite(v)||v<0||v>100))){setError("Recorded retention and churn must be between 0% and 100%. Leave blank if unknown.");return;}
  const duplicate=state.metrics.find(m=>m.productId===draft.productId&&m.period==="monthly"&&m.date===draft.date);
  const prev=state.metrics.find(m=>m.id===draft.id);
  const id=prev?.id??duplicate?.id??newId("metric");
  const item:ProductMetricSnapshot={id,productId:draft.productId,date:draft.date,period:"monthly",...vals,
    retentionPct:retention,churnPct:churn,source:"manual"};
  hq.upsert("metrics",item);setDraft(null);setError("");
 }
 const exportScores=()=>downloadCSV("ryzova-hq-product-growth-demo.csv",scores.map(x=>({
  product:x.productName,date:x.date??"",total_users:x.totalUsers??"",dau:x.dau??"",wau:x.wau??"",mau:x.mau??"",
  paid_users:x.paidUsers??"",new_registrations:x.newRegistrations??"",
  retention_pct:x.retention??"",churn_pct:x.churn??"",mau_change_pct:x.mauChangePct??"",source:"fictional demo snapshots"})));
 const show=(n:number|null)=>n===null?"Not recorded":formatNumber(n);
 return <div>
  <PageTitle eyebrow="Growth / Users" title="Users & growth intelligence"
   subtitle="Track manually recorded activity by product, with explicit unknowns and no invented cohort retention."
   action={<div className="flex flex-wrap gap-2"><button className={buttonSecondary} onClick={exportScores}><Download size={14}/> CSV</button><button className={buttonPrimary} onClick={openNew}><Plus size={15}/> Record snapshot</button></div>}/>
  <div className="mb-5 flex flex-wrap items-end gap-3">
   <FormField label="As of month"><input type="month" className={inputClass} aria-label="Growth as-of month" value={asOf} onChange={e=>setAsOf(e.target.value)}/></FormField>
   <FormField label="Product"><select className={inputClass} aria-label="Growth product filter" value={productFilter} onChange={e=>setProductFilter(e.target.value)}><option value="">All products (sum, not unique)</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
  </div>
  <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([
    ["Latest recorded MAU (sum)",totals.sumMAU],
    ["Summed paid users",totals.sumPaid],
    ["New registrations",totals.sumNew],
    ["Products with snapshots",totals.coveredProducts],
  ] as const).map(([label,val])=><Card className="p-5" key={label}><p className="text-[11px] text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold">{formatNumber(val)}</p></Card>)}</div>
  <p className="mb-5 text-xs leading-relaxed text-muted-foreground">Each scorecard uses the most recent snapshot on or before the selected month, which can be stale. Product totals can include the same person more than once. {totals.retentionCoverage} products have recorded retention values and {totals.churnCoverage} have recorded churn; missing values are not zero.</p>
  <Card className="p-5 sm:p-6"><CardTitle title="Growth trend" subtitle="Latest manually entered monthly snapshot per product, not summed duplicate snapshots on the same product/month."
   action={<select className={inputClass+" !w-auto"} aria-label="Growth chart metric" value={metric} onChange={e=>setMetric(e.target.value as ChartMetric)}>{possibleMetrics.map(m=><option key={m} value={m}>{m.replaceAll("_"," ")}</option>)}</select>}/>
   <div className="mt-5"><BIChart state={forChart} configuration={chart} height={280}/></div>
  </Card>
  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    {scores.map(x=><Card key={x.productId} className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold">{x.productName}</h3><p className="mt-1 text-[11px] text-muted-foreground">{x.date?fmtDate(x.date):"No metric snapshot"}</p></div><button className="text-gold" onClick={()=>go("products")} aria-label={"View "+x.productName+" product"}><ArrowUpRight size={16}/></button></div>
      <p className="mt-4 text-2xl font-semibold">{show(x.mau)} <span className="text-xs font-normal text-muted-foreground">MAU</span></p>
      <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]"><div><p className="text-muted-foreground">MAU change</p><p className="mt-1 font-medium">{x.mauChangePct===null?"No comparable snapshot":(x.mauChangePct>0?"+":"")+x.mauChangePct.toFixed(1)+"%"}</p></div><div><p className="text-muted-foreground">Paid users</p><p className="mt-1 font-medium">{show(x.paidUsers)}</p></div><div><p className="text-muted-foreground">Recorded retention</p><p className="mt-1 font-medium">{x.retention===null?"Not recorded":x.retention.toFixed(1)+"%"}</p></div><div><p className="text-muted-foreground">Recorded churn</p><p className="mt-1 font-medium">{x.churn===null?"Not recorded":x.churn.toFixed(1)+"%"}</p></div></div>
    </Card>)}
  </div>
  <Card className="mt-5 p-5 sm:p-6"><CardTitle title="Manual snapshot history" subtitle="Recent measurements, with editing and delete confirmation."/>
   <div className="mt-4 overflow-auto"><table className="w-full min-w-[580px] text-left text-xs">
    <thead className="border-b border-border/70 text-[10px] text-muted-foreground"><tr><th className="px-2 py-3">Date</th><th className="px-2 py-3">Product</th><th className="px-2 py-3 text-right">MAU</th><th className="px-2 py-3 text-right">Paid</th><th className="px-2 py-3">Retention</th><th className="px-2 py-3 text-right">Actions</th></tr></thead>
    <tbody className="divide-y divide-border/70">{visibleSnapshots.map(m=><tr key={m.id}><td className="px-2 py-3">{m.date}</td><td className="px-2 py-3">{state.products.find(p=>p.id===m.productId)?.name??"Unknown"}</td><td className="px-2 py-3 text-right">{formatNumber(m.mau??0)}</td><td className="px-2 py-3 text-right">{formatNumber(m.paidUsers)}</td><td className="px-2 py-3">{m.retentionPct===undefined?"—":m.retentionPct+"%"}</td><td className="px-2 py-3 text-right"><button className="mr-2 text-muted-foreground hover:text-gold" aria-label={"Edit snapshot "+m.id} onClick={()=>{setDraft(defaultDraft(m.productId,m));setError("")}}><Pencil size={14}/></button><button className="text-muted-foreground hover:text-negative" aria-label={"Delete snapshot "+m.id} onClick={()=>setDeleteId(m.id)}><Trash2 size={14}/></button></td></tr>)}</tbody>
   </table></div>
   {!visibleSnapshots.length&&<Empty title="No measurements" detail="Use Record snapshot to add a fictional product-metric measurement."/>}
  </Card>
  {deleteId&&<div role="alertdialog" aria-modal="true" aria-label="Delete metric snapshot" className="mt-4 rounded-xl border border-negative/25 bg-card p-4"><p className="text-xs">Delete this demo measurement? It will disappear from trend charts.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setDeleteId(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove("metrics",deleteId);setDeleteId(null)}}>Delete</button></div></div>}
  {draft&&<div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#020B18]/85 p-4"><div role="dialog" aria-modal="true" aria-labelledby="growth-form-heading" className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-[22px] border border-border bg-card p-5 sm:p-7">
   <div className="flex justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-gold">Manual measurement</p><h3 id="growth-form-heading" className="mt-1 text-lg font-semibold">{draft.id?"Edit user snapshot":"Record user snapshot"}</h3></div><button aria-label="Close growth editor" onClick={()=>setDraft(null)}><X size={18}/></button></div>
   <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
    <FormField label="Product"><select className={inputClass} value={draft.productId} onChange={e=>setDraft({...draft,productId:e.target.value})}>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
    <FormField label="Snapshot date"><input required type="date" className={inputClass} value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></FormField>
    {fields.map(k=><FormField key={k} label={countLabels[k]}><input className={inputClass} type="number" min={0} step={1} required value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></FormField>)}
    <FormField label="Recorded retention (%) · optional"><input className={inputClass} type="number" step="any" min={0} max={100} value={draft.retentionPct} onChange={e=>setDraft({...draft,retentionPct:e.target.value})} placeholder="Leave blank if unknown"/></FormField>
    <FormField label="Recorded churn (%) · optional"><input className={inputClass} type="number" step="any" min={0} max={100} value={draft.churnPct} onChange={e=>setDraft({...draft,churnPct:e.target.value})} placeholder="Leave blank if unknown"/></FormField>
    <p className="text-[11px] text-muted-foreground sm:col-span-2">Retained and churned user percentages must come from your own measured definitions. HQ will not infer cohorts from MAU alone.</p>
    {error&&<p role="alert" className="text-xs text-negative sm:col-span-2">{error}</p>}
    <div className="flex justify-end gap-2 sm:col-span-2"><button className={buttonSecondary} type="button" onClick={()=>setDraft(null)}>Cancel</button><button className={buttonPrimary} type="submit">Save demo snapshot</button></div>
   </form>
  </div></div>}
 </div>;
}
