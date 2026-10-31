import { useState, type FormEvent } from "react";
import { Archive, ExternalLink, FolderPlus, Link2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { PRODUCT_STATUSES } from "@/lib/hq/constants";
import { fmtDate } from "@/lib/hq/dates";
import { formatNumber } from "@/lib/hq/money";
import { canDeleteProductCategory, validWebsite } from "@/lib/hq/portfolio";
import { hq, newId } from "@/lib/hq/store";
import type { HQState, Product, ProductCategory, ProductStatus } from "@/lib/hq/types";
import { LinkedLedger } from "./linked-ledger";
import { Workstream } from "./workstream";
import { Card, CardTitle, Empty, FormField, inputClass, Status, buttonPrimary, buttonSecondary } from "./shared";

const groups:[string,ProductStatus[]][]=[
 ["Ideas & Research",["idea","research","concept"]],
 ["Build & Testing",["prototype","development","testing"]],
 ["Beta",["private_beta","public_beta"]],
 ["Live",["live","maintenance"]],
 ["Paused / Archived",["paused","archived"]],
];

export function ProductBoard({state,ids,open}:{state:HQState;ids:Set<string>;open:(id:string)=>void}) {
 return <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-5">
  {groups.map(([group,statuses])=>{
   const products=state.products.filter(p=>ids.has(p.id)&&statuses.includes(p.status));
   return <Card className="min-w-0 p-3.5" key={group}>
    <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-xs font-semibold">{group}</h2><span className="rounded-full bg-gold/10 px-2 py-1 text-[10px] text-gold">{products.length}</span></div>
    <div className="space-y-2">{products.map(p=><div className="rounded-xl border border-border/70 bg-background/60 p-3" key={p.id}>
      <button onClick={()=>open(p.id)} className="text-left text-xs font-semibold leading-relaxed hover:text-gold">{p.name}</button>
      <p className="mt-1 text-[10px] text-muted-foreground">v{p.version} · {p.progress}% progress</p>
      <select className={inputClass+" mt-3 !h-8 !text-[10px]"} aria-label={"Change status of "+p.name} value={p.status} onChange={e=>hq.upsert("products",{...p,status:e.target.value as ProductStatus},{summary:"Changed product status: "+p.name+" → "+e.target.value.replaceAll("_"," ")})}>{PRODUCT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select>
     </div>)}{!products.length&&<p className="py-8 text-center text-[11px] text-muted-foreground">No products</p>}</div>
   </Card>})}
 </div>;
}

export function ProductCategories({state}:{state:HQState}) {
 const [editing,setEditing]=useState<ProductCategory|null>(null);
 const [error,setError]=useState("");
 const [confirm,setConfirm]=useState<string|null>(null);
 function save(e:FormEvent){e.preventDefault();if(!editing)return;
  const name=editing.name.trim();
  if(!name||name.length>80){setError("Category name must be 1–80 characters.");return;}
  if(state.productCategories.some(c=>c.id!==editing.id&&c.name.toLowerCase()===name.toLowerCase())){setError("A category with this name already exists.");return;}
  hq.upsert("productCategories",{...editing,name});setEditing(null);setError("");
 }
 return <Card className="mt-5 p-5 sm:p-6">
  <CardTitle title="Product categories" subtitle="Define your own portfolio taxonomy; assigned product categories cannot be deleted."
    action={<button className={buttonSecondary+" !h-8 !px-3 !text-xs"} onClick={()=>{setEditing({id:newId("pc"),name:""});setError("")}}><FolderPlus size={14}/> New category</button>}/>
  <div className="mt-4 flex flex-wrap gap-2">{state.productCategories.map(c=><div className="flex items-center gap-2 rounded-xl border border-border/70 px-3 py-2" key={c.id}><span className="text-xs">{c.name}</span><span className="text-[10px] text-muted-foreground">{state.products.filter(p=>p.categoryId===c.id).length}</span>
   <button onClick={()=>{setEditing({...c});setError("")}} aria-label={"Edit category "+c.name} className="text-muted-foreground hover:text-gold"><Pencil size={13}/></button>
   <button onClick={()=>{if(!canDeleteProductCategory(state,c.id)){setError("Reassign products before deleting this category.");return;}setConfirm(c.id);setError("")}} aria-label={"Delete category "+c.name} className="text-muted-foreground hover:text-negative"><Trash2 size={13}/></button>
  </div>)}</div>
  {editing&&<form onSubmit={save} className="mt-4 flex flex-wrap gap-2"><input aria-label="Product category name" required className={inputClass+" max-w-xs"} maxLength={80} value={editing.name} onChange={e=>setEditing({...editing,name:e.target.value})}/><button className={buttonPrimary} type="submit">Save category</button><button className={buttonSecondary} type="button" onClick={()=>setEditing(null)}>Cancel</button></form>}
  {error&&<p role="alert" className="mt-3 text-xs text-negative">{error}</p>}
  {confirm&&<div role="alertdialog" aria-modal="true" aria-label="Confirm product category removal" className="mt-4 rounded-xl border border-negative/30 p-4 text-xs"><p>Delete unused category? No product data will be removed.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setConfirm(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{if(canDeleteProductCategory(state,confirm))hq.remove("productCategories",confirm);setConfirm(null)}}>Delete</button></div></div>}
 </Card>;
}

export function ProductDetailOps({state,product}:{state:HQState;product:Product}){
 const [newLink,setNewLink]=useState({label:"",url:""});
 const [linkError,setLinkError]=useState("");
 const [showLinks,setShowLinks]=useState(false);
 const [confirmArchive,setConfirmArchive]=useState(false);
 const [version,setVersion]=useState<string|null>(null);
 const [progress,setProgress]=useState<string|null>(null);
 const history=state.activity.filter(a=>a.entityId===product.id&&a.entity==="product").slice(0,10);
 const metrics=[...state.metrics].filter(m=>m.productId===product.id).sort((a,b)=>b.date.localeCompare(a.date));
 const linked=state.recurring.filter(r=>r.productId===product.id&&r.active);
 function addLink(e:FormEvent){e.preventDefault();
  const label=newLink.label.trim(),url=newLink.url.trim();
  if(!label||!validWebsite(url)||!url){setLinkError("Enter a label and HTTPS URL.");return;}
  if(product.links.some(l=>l.url===url)){setLinkError("This link is already added.");return;}
  hq.upsert("products",{...product,links:[...product.links,{label,url}]});setNewLink({label:"",url:""});setLinkError("");setShowLinks(false);
 }
 return <div className="space-y-4">
  <Card className="p-5 sm:p-6">
   <CardTitle title="Product lifecycle" subtitle="Update release status, version and development progress without changing financial records."/>
   <div className="mt-5 grid gap-3 sm:grid-cols-3">
    <FormField label="Lifecycle status"><select aria-label="Product lifecycle status" className={inputClass} value={product.status} onChange={e=>hq.upsert("products",{...product,status:e.target.value as ProductStatus},{summary:"Updated lifecycle: "+product.name+" → "+e.target.value.replaceAll("_"," ")})}>{PRODUCT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></FormField>
    <FormField label="Version"><div className="flex gap-2"><input className={inputClass} maxLength={40} value={version??product.version} onChange={e=>setVersion(e.target.value)}/><button className={buttonSecondary+" !px-3"} disabled={version===null||!version.trim()} onClick={()=>{hq.upsert("products",{...product,version:version?.trim()||product.version});setVersion(null)}}>Save</button></div></FormField>
    <FormField label="Progress (%)"><div className="flex gap-2"><input type="number" min={0} max={100} className={inputClass} value={progress??String(product.progress)} onChange={e=>setProgress(e.target.value)}/><button className={buttonSecondary+" !px-3"} disabled={progress===null||!Number.isFinite(Number(progress))||Number(progress)<0||Number(progress)>100} onClick={()=>{hq.upsert("products",{...product,progress:Number(progress)});setProgress(null)}}>Save</button></div></FormField>
   </div>
   <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4"><p className="text-[11px] text-muted-foreground">Archiving hides a product from active counts but preserves its financial history, tasks, user metrics and audit activity.</p>
    <button className={buttonSecondary+" !h-9"} onClick={()=>{if(product.status==="archived"){hq.upsert("products",{...product,status:"paused"});setConfirmArchive(false)}else setConfirmArchive(true)}}>
      {product.status==="archived"?<RotateCcw size={14}/>:<Archive size={14}/>} {product.status==="archived"?"Restore product":"Archive product"}</button></div>
   {confirmArchive&&<div className="mt-3 rounded-xl border border-gold/25 bg-gold/[.04] p-3"><p className="text-xs">Archive {product.name}? Existing records will remain intact.</p><div className="mt-2 flex gap-2"><button className={buttonSecondary} onClick={()=>setConfirmArchive(false)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.upsert("products",{...product,status:"archived"});setConfirmArchive(false)}}>Archive</button></div></div>}
  </Card>
  <Workstream state={state} scope={{productId:product.id}}/>
  <LinkedLedger state={state} context={{kind:"product",id:product.id}}/>
  <div className="grid gap-4 lg:grid-cols-2">
   <Card className="p-5 sm:p-6">
    <CardTitle title="Links & assets" subtitle="Save website, repository, research and release-document references." action={<button className={buttonSecondary+" !h-8"} onClick={()=>setShowLinks(x=>!x)}><Plus size={14}/> Add link</button>}/>
    <div className="mt-4 space-y-2">{product.links.map((l,i)=><div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 p-3" key={l.url+"-"+i}>
     <a className="flex min-w-0 items-center gap-2 text-xs hover:text-gold" href={l.url} rel="noreferrer" target="_blank"><Link2 size={14} className="shrink-0 text-gold"/><span className="truncate">{l.label}</span><ExternalLink size={12}/></a>
     <button aria-label={"Remove link "+l.label} className="text-muted-foreground hover:text-negative" onClick={()=>hq.upsert("products",{...product,links:product.links.filter((_,index)=>index!==i)})}><Trash2 size={14}/></button>
    </div>)}{!product.links.length&&<Empty title="No attached links" detail="Add documentation, release notes or demos."/>}</div>
    {showLinks&&<form className="mt-4 space-y-3" onSubmit={addLink}>
     <FormField label="Link label"><input className={inputClass} maxLength={80} required value={newLink.label} onChange={e=>setNewLink({...newLink,label:e.target.value})}/></FormField>
     <FormField label="HTTPS URL"><input className={inputClass} type="url" required value={newLink.url} onChange={e=>setNewLink({...newLink,url:e.target.value})} placeholder="https://"/></FormField>
     {linkError&&<p role="alert" className="text-xs text-negative">{linkError}</p>}
     <button className={buttonPrimary} type="submit">Add link</button>
    </form>}
   </Card>
   <Card className="p-5 sm:p-6">
    <CardTitle title="Activity & snapshots" subtitle="Local change history and manually recorded product-user metrics."/>
    <div className="mt-4 space-y-2">{metrics.slice(0,5).map(m=><div key={m.id} className="flex items-center justify-between rounded-xl border border-border/70 p-3 text-xs">
       <div><p className="font-medium">{fmtDate(m.date)} · {m.period}</p><p className="mt-1 text-[10px] text-muted-foreground">{m.source}</p></div>
       <div className="text-right"><p>{formatNumber(m.mau??0)} MAU</p><p className="mt-1 text-[10px] text-muted-foreground">{formatNumber(m.paidUsers)} paid users</p></div>
      </div>)}{!metrics.length&&<p className="text-xs text-muted-foreground">No user snapshots recorded.</p>}</div>
    <div className="mt-4 border-t border-border/60 pt-4"><p className="mb-3 text-[11px] font-semibold">Recent changes</p>
      {history.map(a=><p key={a.id} className="mb-2 text-[11px] text-muted-foreground">{fmtDate(a.at.slice(0,10))} · {a.summary}</p>)}
      {!history.length&&<p className="text-[11px] text-muted-foreground">Changes will appear here after editing the product.</p>}
    </div>
   </Card>
  </div>
  {linked.length>0&&<Card className="p-5"><CardTitle title="Recurring commitments" subtitle="These rules are forecasts, not actual collected revenue."/><div className="mt-3 flex flex-wrap gap-2">{linked.map(r=><div key={r.id} className="rounded-xl border border-border px-3 py-2 text-xs"><span>{r.name}</span><span className="ml-2 text-muted-foreground">{r.frequency}</span></div>)}</div></Card>}
 </div>;
}
