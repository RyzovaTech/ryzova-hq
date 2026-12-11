import { useState, type FormEvent } from "react";
import type { HQState, StudioProject, ProjectStatus } from "@/lib/hq/types";
import { PROJECT_STATUSES } from "@/lib/hq/constants";
import { projectFinancials } from "@/lib/hq/calc";
import { todayISO } from "@/lib/hq/dates";
import { hq, newId } from "@/lib/hq/store";
import { minorToInput, parseAmountToMinor } from "@/lib/hq/money";
import { Card, FormField, Status, buttonPrimary, buttonSecondary, inputClass, displayMoney } from "./shared";
import { LogoEditor, ProjectLogo } from "./project-logo";

type Draft={record:StudioProject;contract:string;maintenance:string;rate:string};
export function ClientProjects({state,search,statusFilter}:{state:HQState;search:string;statusFilter:string}){
  const [draft,setDraft]=useState<Draft|null>(null);const [error,setError]=useState("");
  const open=(p?:StudioProject)=>{
    const record:StudioProject=p??{id:newId("sp"),name:"",client:"",description:"",status:"lead",contractValueMinor:0,currency:state.reportingCurrency,fxRate:1,startDate:todayISO(),maintenanceMonthlyMinor:0,progress:0,createdAt:new Date().toISOString()};
    setDraft({record,contract:minorToInput(record.contractValueMinor),maintenance:minorToInput(record.maintenanceMonthlyMinor),rate:String(record.fxRate)});setError("");
  };
  const change=(patch:Partial<StudioProject>)=>setDraft(d=>d?{...d,record:{...d.record,...patch}}:d);
  const save=(e:FormEvent)=>{e.preventDefault();if(!draft)return;const p=draft.record;const contract=parseAmountToMinor(draft.contract),maintenance=parseAmountToMinor(draft.maintenance),rate=p.currency===state.reportingCurrency?1:Number(draft.rate);
    if(!p.name.trim()||!p.client.trim()||contract==null||maintenance==null||!Number.isSafeInteger(contract)||!Number.isSafeInteger(maintenance)||contract<0||maintenance<0||!Number.isFinite(rate)||rate<=0||rate>1000000||!Number.isFinite(p.progress)||p.progress<0||p.progress>100){setError("Enter project and client names and valid financial details.");return;}
    hq.upsert("projects",{...p,name:p.name.trim(),client:p.client.trim(),contractValueMinor:contract,maintenanceMonthlyMinor:maintenance,fxRate:rate});setDraft(null);
  };
  const list=state.projects.filter(p=>(statusFilter==="all"||p.status===statusFilter)&&[p.name,p.client,p.description].join(" ").toLowerCase().includes(search.toLowerCase()));
  return <section className="mt-6 space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Client projects · Studio</h2><button className={buttonPrimary} onClick={()=>open()}>Add client project</button></div>
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map(p=>{const f=projectFinancials(state,p.id);return <Card key={p.id} className="p-5"><div className="flex items-center justify-between gap-3"><ProjectLogo value={p.logoDataUrl} name={p.name}/><Status value={p.status}/></div><h3 className="mt-3 font-semibold">{p.name}</h3><p className="text-xs text-muted-foreground">{p.client}</p><p className="mt-2 text-xs">{p.description}</p><div className="mt-4 grid grid-cols-2 gap-3 text-sm">{[["Lifetime revenue",f.revenue],["Expenses",f.expenses],["Net contribution",f.profit],["Outstanding",f.outstanding]].map(([label,value])=><div key={String(label)}><p className="text-xs text-muted-foreground">{label}</p><p>{displayMoney(state,Number(value))}</p></div>)}</div><button className={buttonSecondary+" mt-4 w-full"} onClick={()=>open(p)}>Edit client project</button></Card>})}</div>
    {!list.length&&<p className="text-xs text-muted-foreground">No matching client projects.</p>}
    {draft&&<div className="fixed inset-0 z-[70] flex items-center justify-center overflow-auto bg-[#020B18]/75 p-4"><div role="dialog" aria-modal="true" aria-labelledby="client-editor" className="my-auto w-full max-w-xl rounded-2xl border border-border bg-card p-6"><h2 id="client-editor" className="mb-4 text-lg font-semibold">Client project</h2><form onSubmit={save} className="space-y-3">
    <LogoEditor value={draft.record.logoDataUrl} onChange={logoDataUrl=>change({logoDataUrl:logoDataUrl||undefined})}/>
    <FormField label="Project name"><input className={inputClass} required maxLength={90} value={draft.record.name} onChange={e=>change({name:e.target.value})}/></FormField>
    <FormField label="Client name"><input className={inputClass} required maxLength={90} value={draft.record.client} onChange={e=>change({client:e.target.value})}/></FormField>
    <FormField label="Status"><select className={inputClass} value={draft.record.status} onChange={e=>change({status:e.target.value as ProjectStatus})}>{PROJECT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></FormField>
    <FormField label="Description"><textarea className={inputClass+" !h-20 py-2"} value={draft.record.description} onChange={e=>change({description:e.target.value})}/></FormField>
    <details className="space-y-3 rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm">More project details (optional)</summary>
    <FormField label="Contact email"><input className={inputClass} type="email" value={draft.record.contactEmail??""} onChange={e=>change({contactEmail:e.target.value||undefined})}/></FormField>
    <FormField label="Start date"><input className={inputClass} type="date" value={draft.record.startDate} onChange={e=>change({startDate:e.target.value})}/></FormField>
    <FormField label="Delivery date"><input className={inputClass} type="date" value={draft.record.deliveryDate??""} onChange={e=>change({deliveryDate:e.target.value||undefined})}/></FormField>
    <FormField label="Contract currency"><select className={inputClass} value={draft.record.currency} onChange={e=>{change({currency:e.target.value});setDraft(d=>d?{...d,rate:e.target.value===state.reportingCurrency?"1":""}:d)}}>{state.currencies.map(c=><option key={c.code} value={c.code}>{c.code}</option>)}</select></FormField>
    <FormField label="Contract amount"><input className={inputClass} inputMode="decimal" value={draft.contract} onChange={e=>setDraft(d=>d?{...d,contract:e.target.value}:d)}/></FormField>
    <FormField label="Monthly maintenance"><input className={inputClass} inputMode="decimal" value={draft.maintenance} onChange={e=>setDraft(d=>d?{...d,maintenance:e.target.value}:d)}/></FormField>
    {draft.record.currency!==state.reportingCurrency&&<FormField label={"Manual FX to "+state.reportingCurrency}><input className={inputClass} inputMode="decimal" value={draft.rate} onChange={e=>setDraft(d=>d?{...d,rate:e.target.value}:d)}/></FormField>}
    <FormField label="Progress (%)"><input className={inputClass} type="number" min="0" max="100" value={draft.record.progress} onChange={e=>change({progress:Number(e.target.value)})}/></FormField>
    </details>{error&&<p role="alert" className="text-sm text-negative">{error}</p>}<div className="flex justify-end gap-2"><button type="button" className={buttonSecondary} onClick={()=>setDraft(null)}>Cancel</button><button className={buttonPrimary} type="submit">Save client project</button></div><p className="text-xs text-muted-foreground">Test records only. Contract details do not create ledger income; use Daily Sheet for payments.</p></form></div></div>}
  </section>;
}
