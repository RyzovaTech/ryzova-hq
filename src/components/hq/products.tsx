import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BarChart3, Box, Check, ChevronRight, ExternalLink, FolderPlus, Globe2, Layers3, Pencil, Plus, Search, TrendingUp, Users, X } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, Tooltip, XAxis } from "recharts";
import type { HQState, Product, ProductMetricSnapshot, ProductStatus } from "@/lib/hq/types";
import { currentRate, latestMetric, latestValuation, productFinancials, timeSeries } from "@/lib/hq/calc";
import { fmtDate, suggestGrouping, todayISO } from "@/lib/hq/dates";
import { formatNumber } from "@/lib/hq/money";
import { hq, newId } from "@/lib/hq/store";
import { PRODUCT_STATUSES } from "@/lib/hq/constants";
import { validDate, validWebsite } from "@/lib/hq/portfolio";
import { ProductBoard, ProductCategories, ProductDetailOps } from "./product-ops";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, PageTitle, Status, buttonPrimary, buttonSecondary } from "./shared";

type ProductDraft = { id?:string;createdAt?:string;name:string;tagline:string;description:string;categoryId:string;status:ProductStatus;version:string;launchDate:string;website:string;repository:string;owner:string;progress:string;notes:string };
function draftFrom(p?:Product):ProductDraft { return p?{id:p.id,createdAt:p.createdAt,name:p.name,tagline:p.tagline,description:p.description,categoryId:p.categoryId,status:p.status,version:p.version,launchDate:p.launchDate??"",website:p.website??"",repository:p.repository??"",owner:p.owner,progress:String(p.progress),notes:p.notes}:{name:"",tagline:"",description:"",categoryId:"pc-productivity",status:"idea",version:"0.1.0",launchDate:"",website:"",repository:"",owner:"Ryzova",progress:"0",notes:""}; }
const safeURL = (x:string) => validWebsite(x);

export function Products({state,focusProductId}:{state:HQState;focusProductId?:string|null}) {
 const [search,setSearch]=useState("");const [filter,setFilter]=useState("all");const [selected,setSelected]=useState<string|null>(null);
 const [draft,setDraft]=useState<ProductDraft|null>(null);const [error,setError]=useState("");const [catName,setCatName]=useState("");const [metricsMode,setMetricsMode]=useState(false);
 const [view,setView]=useState<"cards"|"board">("cards");const [categoriesOpen,setCategoriesOpen]=useState(false);
 const [metrics,setMetrics]=useState({date:todayISO(),totalUsers:"",mau:"",dau:"",wau:"",newRegistrations:"",paidUsers:"",freeUsers:""});
 useEffect(()=>{if(focusProductId)setSelected(focusProductId)},[focusProductId]);
 const product=state.products.find(p=>p.id===selected);
 const list=useMemo(()=>state.products.filter(p=>(filter==="all"||p.status===filter||p.categoryId===filter)&&[p.name,p.description,p.tagline].join(" ").toLowerCase().includes(search.toLowerCase())),[state.products,filter,search]);
 const details=product?productFinancials(state,product.id,state.ui.dateRange):null;
 const metric=product?latestMetric(state,product.id):null;
 const valuation=product?latestValuation(state,"product",product.id):null;
 const series=product?timeSeries(state.transactions.filter(t=>t.productId===product.id),state.ui.dateRange,suggestGrouping(state.ui.dateRange)).map(x=>({label:x.label,v:x.revenue/100*currentRate(state,state.reportingCurrency,state.ui.displayCurrency)})):[];

 const saveProduct=(event:FormEvent)=>{event.preventDefault();if(!draft)return;const name=draft.name.trim(),progress=Number(draft.progress);
   if(!name){setError("Product name is required.");return;}
   if(!Number.isFinite(progress)||progress<0||progress>100){setError("Progress must be between 0 and 100.");return;}
   if(!safeURL(draft.website)||!safeURL(draft.repository)){setError("Website and repository URLs must use HTTPS.");return;}
   if(draft.launchDate&&!validDate(draft.launchDate)){setError("Invalid launch date.");return;}
   if(!state.productCategories.some(c=>c.id===draft.categoryId)){setError("Choose a valid product category.");return;}
   if(state.products.some(p=>p.id!==draft.id&&p.name.trim().toLowerCase()===name.toLowerCase())){setError("This product name already exists.");return;}
   const old=state.products.find(p=>p.id===draft.id);
   const item:Product={id:draft.id??newId("p"),name,tagline:draft.tagline.trim(),description:draft.description.trim(),categoryId:draft.categoryId,status:draft.status,version:draft.version.trim(),launchDate:draft.launchDate||undefined,website:draft.website.trim()||undefined,repository:draft.repository.trim()||undefined,owner:draft.owner.trim()||"Ryzova",progress,notes:draft.notes.trim(),links:old?.links??[],createdAt:draft.createdAt??new Date().toISOString()};
   hq.upsert("products",item);setSelected(item.id);setDraft(null);setError("");
 };
 const saveMetric=(event:FormEvent)=>{event.preventDefault();if(!product)return;
   if(!validDate(metrics.date)||metrics.date>todayISO()){setError("Choose a valid past or current metric snapshot date.");return;}
   const keys=["totalUsers","mau","dau","wau","newRegistrations","paidUsers","freeUsers"] as const;
   const nums=Object.fromEntries(keys.map(k=>[k,Number(metrics[k])])) as Record<(typeof keys)[number],number>;
   if(keys.some(k=>!Number.isSafeInteger(nums[k])||nums[k]<0||nums[k]>1_000_000_000)){setError("User counts must be non-negative whole numbers.");return;}
   if(nums.dau>nums.wau||nums.wau>nums.mau||nums.mau>nums.totalUsers){setError("Metrics must satisfy DAU ≤ WAU ≤ MAU ≤ total users.");return;}
   if(nums.paidUsers+nums.freeUsers>nums.totalUsers||nums.newRegistrations>nums.totalUsers){setError("Paid/free users and new registrations cannot exceed total registered users.");return;}
   const existing=state.metrics.find(m=>m.productId===product.id&&m.period==="monthly"&&m.date===metrics.date);
   const obj:ProductMetricSnapshot={id:existing?.id??newId("metric"),productId:product.id,date:metrics.date,period:"monthly",...nums,retentionPct:existing?.retentionPct,churnPct:existing?.churnPct,source:"manual"};
   hq.upsert("metrics",obj);setMetricsMode(false);setError("");
 };
 const saveCategory=()=>{const name=catName.trim();if(name&&!state.productCategories.some(c=>c.name.toLowerCase()===name.toLowerCase())){const id=newId("pc");hq.upsert("productCategories",{id,name});if(draft)setDraft({...draft,categoryId:id});}setCatName("");};

 return <div>
   <PageTitle eyebrow="Portfolio / Products" title={product?"Product intelligence":"Your product portfolio"} subtitle={product?"Development status, transactions, activity and growth in one place.":"Every idea, beta and live application, organized as a company portfolio."} action={<div className="flex flex-wrap gap-2">{product&&<button className={buttonSecondary} onClick={()=>setSelected(null)}><ArrowLeft size={15}/> Portfolio</button>}<button className={buttonPrimary} onClick={()=>{setDraft(draftFrom(product));setError("")}}>{product?<Pencil size={15}/>:<Plus size={16}/>} {product?"Edit product":"Add product"}</button></div>}/>
   {!product ? <>
     <div className="mb-5 grid gap-3 sm:grid-cols-3">
       {[["Active products",state.products.filter(p=>p.status!=="archived").length],["Live / Maintenance",state.products.filter(p=>["live","maintenance"].includes(p.status)).length],["In development / Beta",state.products.filter(p=>["development","prototype","testing","private_beta","public_beta"].includes(p.status)).length]].map(([label,num])=><Card key={String(label)} className="p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{num}</p></Card>)}
     </div>
     <div className="mb-6 flex flex-wrap gap-2"><div className="relative min-w-[210px] flex-1"><Search size={15} className="absolute left-3 top-3 text-muted-foreground"/><input className={inputClass+" pl-9"} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search your products..."/></div><select className={inputClass+" max-w-[190px]"} value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter products"><option value="all">All categories / statuses</option><optgroup label="Categories">{state.productCategories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</optgroup><optgroup label="Statuses">{PRODUCT_STATUSES.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</optgroup></select></div>
     <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2"><button className={(view==="cards"?buttonPrimary:buttonSecondary)+" !h-9"} onClick={()=>setView("cards")}>Cards</button><button className={(view==="board"?buttonPrimary:buttonSecondary)+" !h-9"} onClick={()=>setView("board")}>Lifecycle board</button></div><button className={buttonSecondary+" !h-9"} onClick={()=>setCategoriesOpen(x=>!x)}><FolderPlus size={14}/> {categoriesOpen?"Hide categories":"Manage categories"}</button></div>
     {view==="board"?<ProductBoard state={state} ids={new Set(list.map(p=>p.id))} open={setSelected}/>:<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map(p=>{const finance=productFinancials(state,p.id,state.ui.dateRange);const user=latestMetric(state,p.id);const cat=state.productCategories.find(c=>c.id===p.categoryId);return <button key={p.id} onClick={()=>setSelected(p.id)} className="group rounded-[22px] border border-border/70 bg-card/75 p-5 text-left shadow-[0_14px_40px_-30px_rgba(0,0,0,.5)] transition hover:-translate-y-1 hover:border-gold/40 hover:shadow-xl">
         <div className="mb-5 flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-gold/20 bg-gold/[.07] text-gold"><Box size={22}/></span><Status value={p.status}/></div>
         <h3 className="text-base font-semibold tracking-tight">{p.name}</h3><p className="mt-1 line-clamp-2 min-h-[38px] text-xs leading-relaxed text-muted-foreground">{p.tagline||p.description||"New product · demo"}</p>
         <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground"><Layers3 size={13}/>{cat?.name||"Uncategorised"}<span className="text-border">/</span>{p.version||"—"}</div>
         <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border/60 pt-4"><div><p className="text-[10px] text-muted-foreground">Period revenue</p><p className="mt-1 text-sm font-semibold">{displayMoney(state,finance.revenue,true)}</p></div><div><p className="text-[10px] text-muted-foreground">Monthly users</p><p className="mt-1 text-sm font-semibold">{formatNumber(user?.mau??0,true)}</p></div></div>
         <div className="mt-4 flex items-center justify-between text-[10px] text-muted-foreground"><span>Development progress</span><span>{p.progress}%</span></div><div className="mt-2 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-gold transition-all" style={{width:p.progress+"%"}}/></div>
         <div className="mt-4 flex items-center justify-end gap-1 text-xs font-medium text-gold">Open product <ChevronRight size={14}/></div>
       </button>})}</div>}
     {categoriesOpen&&<ProductCategories state={state}/>}
     {!list.length&&<Empty title="No products found" detail="Try another search or create your first demo product."/>}
   </>:<div className="space-y-5">
     <Card className="relative overflow-hidden bg-gradient-to-br from-card via-card to-gold/[.07] p-6 sm:p-8"><div className="flex flex-wrap justify-between gap-5"><div><div className="flex flex-wrap items-center gap-2"><Status value={product.status}/><span className="text-xs text-muted-foreground">Version {product.version}</span></div><h2 className="mt-4 font-display text-[38px] leading-tight">{product.name}</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{product.description||product.tagline||"No description yet"}</p></div><div className="flex gap-2">{product.website&&<a className={buttonSecondary} href={product.website} target="_blank" rel="noreferrer"><Globe2 size={15}/> Website <ExternalLink size={13}/></a>}{product.repository&&<a className={buttonSecondary} href={product.repository} target="_blank" rel="noreferrer"><Box size={15}/> Source <ExternalLink size={13}/></a>}</div></div><div className="mt-7"><div className="mb-2 flex items-center justify-between text-xs"><span className="text-muted-foreground">Delivery progress</span><span>{product.progress}%</span></div><div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-gold" style={{width:product.progress+"%"}}/></div></div></Card>
     <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Revenue",details?.revenue??0],["Expenses",details?.expenses??0],["Net contribution",details?.profit??0],["Monthly recurring",details?.mrr??0]].map(([label,num])=><Card key={String(label)} className="p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-3 text-xl font-semibold tracking-tight">{displayMoney(state,Number(num),true)}</p></Card>)}</div>
     <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(270px,1fr)]">
       <Card className="p-6"><CardTitle title="Product revenue" subtitle={"Recorded ledger income · "+state.ui.displayCurrency+" (sample display FX)"}/><div className="mt-6 h-[220px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series}><XAxis dataKey="label" tickLine={false} axisLine={false} tick={{fontSize:10,fill:"var(--muted-foreground)"}} minTickGap={22}/><Tooltip/><Area type="monotone" dataKey="v" stroke="#D7B677" strokeWidth={2.3} fill="#D7B677" fillOpacity={.09}/></AreaChart></ResponsiveContainer></div></Card>
       <Card className="p-6"><CardTitle title="Users & valuation" subtitle="Latest recorded manual snapshots"/><div className="mt-5 space-y-4"><div className="flex justify-between gap-3 text-xs"><span className="text-muted-foreground">Total registered</span><strong>{formatNumber(metric?.totalUsers??0)}</strong></div><div className="flex justify-between gap-3 text-xs"><span className="text-muted-foreground">Monthly active</span><strong>{formatNumber(metric?.mau??0)}</strong></div><div className="flex justify-between gap-3 text-xs"><span className="text-muted-foreground">Paying users</span><strong>{formatNumber(metric?.paidUsers??0)}</strong></div><div className="flex justify-between gap-3 border-t border-border pt-4 text-xs"><span className="text-muted-foreground">Product value · estimate</span><strong className="text-gold">{valuation?displayMoney(state,valuation.reportingAmountMinor,true):"Not recorded"}</strong></div></div><button onClick={()=>{setError("");setMetrics({date:todayISO(),totalUsers:String(metric?.totalUsers??0),mau:String(metric?.mau??0),dau:String(metric?.dau??0),wau:String(metric?.wau??0),newRegistrations:"0",paidUsers:String(metric?.paidUsers??0),freeUsers:String(metric?.freeUsers??0)});setMetricsMode(true)}} className={buttonSecondary+" mt-5 w-full"}><Users size={15}/> Record user metrics</button></Card>
     </div>
     <Card className="p-6"><CardTitle title="Product details" subtitle="Metadata and operational notes"/><div className="mt-5 grid gap-5 text-xs sm:grid-cols-2"><div><p className="text-muted-foreground">Category</p><p className="mt-1 font-medium">{state.productCategories.find(c=>c.id===product.categoryId)?.name??"—"}</p></div><div><p className="text-muted-foreground">Launch date</p><p className="mt-1 font-medium">{fmtDate(product.launchDate)}</p></div><div><p className="text-muted-foreground">Owner</p><p className="mt-1 font-medium">{product.owner||"—"}</p></div><div><p className="text-muted-foreground">Demo metrics source</p><p className="mt-1 font-medium capitalize">{metric?.source??"Not recorded"}</p></div></div>{product.notes&&<p className="mt-5 rounded-xl bg-background/60 p-4 text-xs leading-relaxed text-muted-foreground">{product.notes}</p>}</Card>
     <ProductDetailOps state={state} product={product}/>
   </div>}
   {draft&&<div className="fixed inset-0 z-[70] flex items-center justify-center overflow-auto bg-[#020B18]/75 p-4 backdrop-blur-sm" onMouseDown={e=>{if(e.currentTarget===e.target)setDraft(null)}}><div role="dialog" aria-modal="true" aria-labelledby="product-editor" className="my-auto w-full max-w-2xl rounded-[24px] border border-border bg-card p-6 shadow-2xl">
      <div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-[.2em] text-gold">Portfolio manager</p><h2 id="product-editor" className="mt-1 text-xl font-semibold">{draft.id?"Edit product":"New product"}</h2></div><button aria-label="Close" onClick={()=>setDraft(null)} className="p-2 text-muted-foreground hover:text-foreground"><X size={17}/></button></div>
      <form onSubmit={saveProduct} className="space-y-4">
       <div className="grid gap-3 sm:grid-cols-2"><FormField label="Product name"><input className={inputClass} required maxLength={90} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></FormField><FormField label="Version"><input className={inputClass} value={draft.version} onChange={e=>setDraft({...draft,version:e.target.value})}/></FormField></div>
       <FormField label="Tagline"><input className={inputClass} maxLength={180} value={draft.tagline} onChange={e=>setDraft({...draft,tagline:e.target.value})}/></FormField>
       <FormField label="Description"><textarea className={inputClass+" !h-20 resize-y py-2"} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></FormField>
       <div className="grid gap-3 sm:grid-cols-2"><FormField label="Category"><select className={inputClass} value={draft.categoryId} onChange={e=>setDraft({...draft,categoryId:e.target.value})}>{state.productCategories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></FormField><FormField label="Status"><select className={inputClass} value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as ProductStatus})}>{PRODUCT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></FormField></div>
       <div className="flex gap-2"><input className={inputClass} value={catName} onChange={e=>setCatName(e.target.value)} placeholder="New category name"/><button className={buttonSecondary} type="button" onClick={saveCategory}><FolderPlus size={14}/> Add</button></div>
       <div className="grid gap-3 sm:grid-cols-2"><FormField label="Launch date"><input type="date" className={inputClass} value={draft.launchDate} onChange={e=>setDraft({...draft,launchDate:e.target.value})}/></FormField><FormField label="Progress (%)"><input type="number" className={inputClass} min="0" max="100" value={draft.progress} onChange={e=>setDraft({...draft,progress:e.target.value})}/></FormField></div>
       <div className="grid gap-3 sm:grid-cols-2"><FormField label="Website URL"><input className={inputClass} type="url" placeholder="https://" value={draft.website} onChange={e=>setDraft({...draft,website:e.target.value})}/></FormField><FormField label="Repository URL"><input className={inputClass} type="url" placeholder="https://" value={draft.repository} onChange={e=>setDraft({...draft,repository:e.target.value})}/></FormField></div>
       <FormField label="Owner"><input className={inputClass} value={draft.owner} onChange={e=>setDraft({...draft,owner:e.target.value})}/></FormField>
       <FormField label="Notes"><textarea className={inputClass+" !h-20 resize-y py-2"} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></FormField>
       <p className="text-[11px] text-muted-foreground">Demo only; this edit stays in the current browser.</p>
       {error&&<p role="alert" className="text-xs text-negative">{error}</p>}
       <div className="flex justify-between gap-2"><button type="button" onClick={()=>setDraft(null)} className={buttonSecondary}>Cancel</button><button type="submit" className={buttonPrimary}><Check size={14}/> Save product</button></div>
      </form>
   </div></div>}
   {metricsMode&&product&&<div className="fixed inset-0 z-[70] grid place-items-center overflow-auto bg-[#020B18]/75 p-4"><div role="dialog" aria-modal="true" aria-labelledby="metrics-title" className="my-auto w-full max-w-lg rounded-[22px] border border-border bg-card p-6">
    <div className="flex items-center justify-between"><h2 id="metrics-title" className="text-lg font-semibold">Record monthly users</h2><button aria-label="Close" onClick={()=>setMetricsMode(false)}><X size={18}/></button></div><p className="my-3 text-xs text-muted-foreground">{product.name} · Manual sample metric snapshot</p>
    <form onSubmit={saveMetric} className="grid grid-cols-2 gap-3">
      <FormField label="Date"><input type="date" className={inputClass} value={metrics.date} onChange={e=>setMetrics({...metrics,date:e.target.value})}/></FormField>
      {(["totalUsers","mau","dau","wau","newRegistrations","paidUsers","freeUsers"] as const).map(k=><FormField key={k} label={k.replace(/([A-Z])/g," $1")}><input type="number" min="0" className={inputClass} value={metrics[k]} onChange={e=>setMetrics({...metrics,[k]:e.target.value})}/></FormField>)}
      {error&&<p role="alert" className="col-span-2 text-xs text-negative">{error}</p>}
      <div className="col-span-2 mt-3 flex justify-end gap-2"><button className={buttonSecondary} type="button" onClick={()=>setMetricsMode(false)}>Cancel</button><button className={buttonPrimary} type="submit"><Check size={14}/> Save snapshot</button></div>
    </form>
   </div></div>}
 </div>;
}
