import { useMemo, useState, type FormEvent } from "react";
import { Download, Edit3, LayoutDashboard, Plus, Save, Trash2, X } from "lucide-react";
import { BI_METRIC_OPTIONS, buildChart, chartSourceFor, chartUnit, metricLabel, validChart } from "@/lib/hq/intelligence";
import { downloadCSV } from "@/lib/hq/csv";
import { hq, newId } from "@/lib/hq/store";
import type { ChartConfiguration, ChartDimension, ChartGrouping, ChartMetric, ChartType, DateRangePreset, HQState } from "@/lib/hq/types";
import { BIChart } from "./bi-chart";
import { Card, CardTitle, Empty, FormField, inputClass, buttonPrimary, buttonSecondary } from "./shared";

const rangeOptions:DateRangePreset[]=["30d","90d","ytd","12m","all","custom"];
const groupingOptions:ChartGrouping[]=["day","week","month","quarter","year"];
const chartTypes:ChartType[]=["line","bar","area","donut"];
const dimensions:Record<string,ChartDimension[]>={
 transactions:["time","product","category","business_unit"],
 user_metrics:["time","product"],
 valuations:["time","product"],
 recurring:["product","business_unit"],
};
const fresh=(state:HQState):ChartConfiguration=>({
 id:newId("chart"),name:"Revenue trend",source:"transactions",metric:"revenue",dimension:"time",chartType:"area",
 grouping:"month",dateRange:"12m",currency:state.ui.displayCurrency,filters:{},onDashboard:false,createdAt:new Date().toISOString(),
});
export function ChartStudio({state}:{state:HQState}){
 const [draft,setDraft]=useState<ChartConfiguration|null>(null);
 const [editing,setEditing]=useState(false);
 const [error,setError]=useState("");
 const [confirm,setConfirm]=useState<string|null>(null);
 const [expanded,setExpanded]=useState<string|null>(state.charts[0]?.id??null);
 const preview=useMemo(()=>draft?buildChart(state,draft):null,[state,draft]);
 const setDraftField=(patch:Partial<ChartConfiguration>)=>setDraft(d=>d?{...d,...patch}:d);
 const changeMetric=(metric:ChartMetric)=>{
  const source=chartSourceFor(metric),allowed=dimensions[source]??["time"];
  setDraft(d=>d?{...d,source,metric,dimension:allowed.includes(d.dimension)?d.dimension:allowed[0]!,
   chartType:d.chartType==="donut"&&allowed[0]==="time"?"line":d.chartType,
   filters:source==="transactions"||source==="recurring"||source==="user_metrics"?{productId:d.filters.productId}:{},dateRange:source==="recurring"?"all":d.dateRange}:d);
 };
 const save=(e:FormEvent)=>{e.preventDefault();if(!draft)return;
  const message=validChart(state,draft);
  if(message){setError(message);return;}
  const count=state.charts.length;
  if(!editing&&count>=30){setError("The demo allows up to 30 saved charts.");return;}
  hq.upsert("charts",{...draft,name:draft.name.trim()});setExpanded(draft.id);setDraft(null);setEditing(false);setError("");
 };
 const download=(c:ChartConfiguration)=>{
  const data=buildChart(state,c);
  downloadCSV("ryzova-hq-chart-"+c.id+".csv",data.points.map(p=>({
   chart:c.name,source:c.source,metric:c.metric,dimension:c.dimension,period:c.dateRange,
   label:p.label,value:p.value??"",unit:data.unit,currency:data.unit==="money"?c.currency:"",note:data.note,data_type:"fictional demo",
  })));
 };
 return <div className="space-y-4">
  <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.22em] text-gold">Analytics / Custom reporting</p><h2 className="mt-2 text-xl font-semibold">Chart Studio</h2><p className="mt-1 text-xs text-muted-foreground">Create simple, reusable views across finance, users, valuations and recurring forecasts.</p></div>
   <button className={buttonPrimary} onClick={()=>{setDraft(fresh(state));setEditing(false);setError("")}}><Plus size={15}/> Create chart</button>
  </div>
  <div className="grid gap-4 lg:grid-cols-2">{state.charts.map(c=><Card className="p-5" key={c.id}>
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-semibold">{c.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{metricLabel(c.metric)} · {c.dimension.replaceAll("_"," ")} · {c.source==="recurring"?"current forecast":c.dateRange}</p></div>
     <div className="flex items-center gap-1">
      <button className={"rounded-lg px-2 py-1.5 text-[10px] "+(c.onDashboard?"bg-gold/15 text-gold":"text-muted-foreground hover:text-gold")} onClick={()=>hq.upsert("charts",{...c,onDashboard:!c.onDashboard})} aria-label={(c.onDashboard?"Remove ":"Pin ")+c.name+" dashboard"} title={c.onDashboard?"Remove from overview":"Pin to overview"}><LayoutDashboard size={15}/></button>
      <button className="rounded-lg p-2 text-muted-foreground hover:text-gold" onClick={()=>{setDraft({...c});setEditing(true);setError("")}} aria-label={"Edit chart "+c.name}><Edit3 size={15}/></button>
      <button className="rounded-lg p-2 text-muted-foreground hover:text-gold" onClick={()=>download(c)} aria-label={"Export chart "+c.name}><Download size={15}/></button>
      <button className="rounded-lg p-2 text-muted-foreground hover:text-negative" onClick={()=>setConfirm(c.id)} aria-label={"Delete chart "+c.name}><Trash2 size={15}/></button>
     </div>
    </div>
    <button onClick={()=>setExpanded(expanded===c.id?null:c.id)} className="mb-3 text-[11px] text-gold hover:underline">{expanded===c.id?"Collapse chart":"Expand chart"}</button>
    {expanded===c.id&&<BIChart state={state} configuration={c} height={230}/>}
   </Card>)}</div>
  {!state.charts.length&&<Empty title="No saved charts" detail="Create your first chart to visualize the sample HQ business data."/>}
  {confirm&&<div role="alertdialog" aria-modal="true" aria-label="Confirm chart deletion" className="rounded-xl border border-negative/30 bg-card p-4 text-xs"><p>Delete this saved chart? The underlying finance, user and valuation records are untouched.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setConfirm(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove("charts",confirm);if(expanded===confirm)setExpanded(null);setConfirm(null)}}>Delete chart</button></div></div>}
  {draft&&<div className="rounded-[22px] border border-gold/25 bg-card p-5 sm:p-6">
    <div className="flex flex-wrap justify-between gap-3"><div><p className="text-[10px] uppercase tracking-widest text-gold">Custom chart editor</p><h3 className="mt-1 text-lg font-semibold">{editing?"Edit saved chart":"New chart"}</h3></div><button aria-label="Close chart editor" onClick={()=>setDraft(null)}><X size={17}/></button></div>
    <form onSubmit={save} className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
     <FormField label="Chart name"><input className={inputClass} maxLength={80} value={draft.name} required onChange={e=>setDraftField({name:e.target.value})}/></FormField>
     <FormField label="Metric"><select aria-label="Chart metric" className={inputClass} value={draft.metric} onChange={e=>changeMetric(e.target.value as ChartMetric)}>{BI_METRIC_OPTIONS.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></FormField>
     <FormField label="Compare by"><select className={inputClass} value={draft.dimension} onChange={e=>{const dimension=e.target.value as ChartDimension;setDraftField({dimension,chartType:dimension==="time"&&draft.chartType==="donut"?"line":draft.chartType,filters:draft.source==="valuations"&&dimension==="time"?{}:draft.filters})}}>{dimensions[draft.source]!.map(d=><option key={d} value={d}>{d.replaceAll("_"," ")}</option>)}</select></FormField>
     <FormField label="Chart style"><select className={inputClass} value={draft.chartType} onChange={e=>setDraftField({chartType:e.target.value as ChartType})}>{chartTypes.filter(t=>t!=="donut"||draft.dimension!=="time").map(t=><option key={t} value={t}>{t}</option>)}</select></FormField>
     <FormField label={draft.source==="recurring"?"Date range (not applicable to forecast)":"Date range"}><select disabled={draft.source==="recurring"} className={inputClass} value={draft.dateRange} onChange={e=>setDraftField({dateRange:e.target.value as DateRangePreset})}>{rangeOptions.map(r=><option key={r} value={r}>{r==="custom"?"Custom (top bar)":r}</option>)}</select></FormField>
     <FormField label="Time grouping"><select className={inputClass} disabled={draft.dimension!=="time"} value={draft.grouping} onChange={e=>setDraftField({grouping:e.target.value as ChartGrouping})}>{groupingOptions.map(g=><option key={g}>{g}</option>)}</select></FormField>
     {chartUnit(draft.metric)==="money"&&<FormField label="Currency"><select className={inputClass} value={draft.currency} onChange={e=>setDraftField({currency:e.target.value})}>{state.currencies.map(c=><option key={c.code} value={c.code}>{c.code}</option>)}</select></FormField>}
     {(draft.source!=="valuations"||draft.dimension==="product")&&<FormField label="Product filter"><select className={inputClass} value={draft.filters.productId??""} onChange={e=>setDraftField({filters:{...draft.filters,productId:e.target.value||undefined}})}><option value="">All products</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>}
     {draft.source==="transactions"||draft.source==="recurring"?<FormField label="Business unit filter"><select className={inputClass} value={draft.filters.businessUnitId??""} onChange={e=>setDraftField({filters:{...draft.filters,businessUnitId:e.target.value||undefined}})}><option value="">All divisions</option>{state.businessUnits.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></FormField>:null}
     {draft.source==="transactions"&&<FormField label="Category filter"><select className={inputClass} value={draft.filters.categoryId??""} onChange={e=>setDraftField({filters:{...draft.filters,categoryId:e.target.value||undefined}})}><option value="">All categories</option>{state.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></FormField>}
     <label className="flex items-center gap-2 self-center text-xs"><input type="checkbox" checked={draft.onDashboard} onChange={e=>setDraftField({onDashboard:e.target.checked})} className="accent-[#D7B677]"/> Pin to overview dashboard</label>
     {error&&<p role="alert" className="text-xs text-negative sm:col-span-2 xl:col-span-3">{error}</p>}
     <div className="flex justify-end gap-2 sm:col-span-2 xl:col-span-3"><button type="button" className={buttonSecondary} onClick={()=>setDraft(null)}>Cancel</button><button className={buttonPrimary} type="submit"><Save size={15}/> Save chart</button></div>
    </form>
    <div className="mt-5 border-t border-border/70 pt-5"><p className="mb-3 text-xs font-semibold">Live preview from demo records</p><BIChart state={state} configuration={draft} height={270}/></div>
  </div>}
 </div>;
}
