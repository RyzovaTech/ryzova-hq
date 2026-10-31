import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarClock, Check, ChevronRight, Download, ExternalLink, FolderKanban, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { currentRate, rateForDate } from "@/lib/hq/calc";
import { PROJECT_STATUSES } from "@/lib/hq/constants";
import { fmtDate, todayISO } from "@/lib/hq/dates";
import { formatMoney, minorToInput, parseAmountToMinor } from "@/lib/hq/money";
import { canDeleteClient, clientPerformance, linkedProjectClient, projectPerformance, projectsForClient, studioSummary, validDate, validWebsite, statusGroups } from "@/lib/hq/portfolio";
import { hq, newId } from "@/lib/hq/store";
import { toCSV, downloadCSV } from "@/lib/hq/csv";
import type { HQState, ProjectStatus, StudioClient, StudioProject } from "@/lib/hq/types";
import { Workstream } from "./workstream";
import { LinkedLedger } from "./linked-ledger";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, PageTitle, Status, buttonPrimary, buttonSecondary } from "./shared";

type ProjectDraft={id?:string;createdAt?:string;name:string;clientId:string;description:string;status:ProjectStatus;contractValue:string;currency:string;fxRate:string;startDate:string;deliveryDate:string;maintenanceMonthly:string;progress:string};
type ClientDraft={id?:string;createdAt?:string;name:string;contactEmail:string;contactPhone:string;website:string;notes:string};
const blankClient=():ClientDraft=>({name:"",contactEmail:"",contactPhone:"",website:"",notes:""});
const fromClient=(c:StudioClient):ClientDraft=>({id:c.id,createdAt:c.createdAt,name:c.name,contactEmail:c.contactEmail??"",contactPhone:c.contactPhone??"",website:c.website??"",notes:c.notes});
function draftProject(state:HQState,p?:StudioProject):ProjectDraft {
 const date=p?.startDate??todayISO();
 const currency=p?.currency??state.reportingCurrency;
 return {id:p?.id,createdAt:p?.createdAt,name:p?.name??"",clientId:p?.clientId??state.clients.find(c=>c.name===p?.client)?.id??state.clients[0]?.id??"",description:p?.description??"",
  status:p?.status??"lead",contractValue:minorToInput(p?.contractValueMinor??0),currency,fxRate:String(p?.fxRate??rateForDate(state,currency,state.reportingCurrency,date)??""),
  startDate:date,deliveryDate:p?.deliveryDate??"",maintenanceMonthly:minorToInput(p?.maintenanceMonthlyMinor??0),progress:String(p?.progress??0)};
}
const moneyOrZero=(v:string)=>{const m=parseAmountToMinor(v);return m!==null&&Number.isSafeInteger(m)&&m>=0?m:null};
const emailValid=(s:string)=>!s||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export function Studio({state}:{state:HQState}){
 const [page,setPage]=useState<"projects"|"clients"|"pipeline">("projects");
 const [selectedProject,setSelectedProject]=useState<string|null>(null);
 const [selectedClient,setSelectedClient]=useState<string|null>(null);
 const [projectDraft,setProjectDraft]=useState<ProjectDraft|null>(null);
 const [clientDraft,setClientDraft]=useState<ClientDraft|null>(null);
 const [error,setError]=useState("");
 const [query,setQuery]=useState("");
 const [status,setStatus]=useState("all");
 const [deletePrompt,setDeletePrompt]=useState<{kind:"project"|"client";id:string}|null>(null);
 const project=state.projects.find(p=>p.id===selectedProject);
 const client=state.clients.find(c=>c.id===selectedClient);
 const current=project?projectPerformance(state,project.id):null;
 const totals=studioSummary(state);
 const filtered=useMemo(()=>state.projects.filter(p=>{
  const c=linkedProjectClient(state,p);
  return (status==="all"||p.status===status)&&[p.name,p.description,c?.name??p.client].join(" ").toLowerCase().includes(query.toLowerCase());
 }),[state,status,query]);
 const sorted=[...filtered].sort((a,b)=>a.status==="cancelled"?1:b.status==="cancelled"?-1:b.createdAt.localeCompare(a.createdAt));

 const showProject=(id:string)=>{setSelectedClient(null);setSelectedProject(id);setPage("projects");setError("");};
 const showClient=(id:string)=>{setSelectedProject(null);setSelectedClient(id);setPage("clients");setError("");};
 const openCreateProject=()=>{setProjectDraft(draftProject(state));setError("")};
 const saveClient=(e:FormEvent)=>{e.preventDefault();if(!clientDraft)return;
  const name=clientDraft.name.trim();
  if(!name||name.length>100||!emailValid(clientDraft.contactEmail)||!validWebsite(clientDraft.website)){setError("Enter a client name, a valid email (if provided) and HTTPS website.");return;}
  if(state.clients.some(c=>c.id!==clientDraft.id&&c.name.trim().toLowerCase()===name.toLowerCase())){setError("A client with that name already exists.");return;}
  const item:StudioClient={id:clientDraft.id??newId("client"),name,contactEmail:clientDraft.contactEmail.trim()||undefined,contactPhone:clientDraft.contactPhone.trim()||undefined,
   website:clientDraft.website.trim()||undefined,notes:clientDraft.notes.trim(),createdAt:clientDraft.createdAt??new Date().toISOString()};
  const updated=state.clients.some(c=>c.id===item.id);
  const clients=updated?state.clients.map(c=>c.id===item.id?item:c):[item,...state.clients];
  const projects=state.projects.map(p=>p.clientId===item.id?{...p,client:item.name,contactEmail:item.contactEmail}:p);
  hq.patch({clients,projects},{entity:"studio_client",summary:(updated?"Updated":"Created")+" Studio client: "+name});
  setSelectedClient(item.id);setSelectedProject(null);setClientDraft(null);setError("");
 };
 const saveProject=(e:FormEvent)=>{e.preventDefault();if(!projectDraft)return;
  const name=projectDraft.name.trim();const customer=state.clients.find(c=>c.id===projectDraft.clientId);
  const contract=moneyOrZero(projectDraft.contractValue);
  const maint=moneyOrZero(projectDraft.maintenanceMonthly);
  const progress=Number(projectDraft.progress);const rate=projectDraft.currency===state.reportingCurrency?1:Number(projectDraft.fxRate);
  if(!name||name.length>110||!customer){setError("Provide a project name and select a client.");return;}
  if(!validDate(projectDraft.startDate)||(projectDraft.deliveryDate&&!validDate(projectDraft.deliveryDate))){setError("Enter valid calendar dates.");return;}
  if(contract===null||maint===null){setError("Use valid non-negative contract and maintenance amounts.");return;}
  if(!Number.isFinite(rate)||rate<=0||rate>1_000_000||!Number.isSafeInteger(Math.round(contract*rate))){setError("Enter a valid, safe historical FX conversion rate.");return;}
  if(!Number.isFinite(progress)||progress<0||progress>100){setError("Progress must be between 0 and 100.");return;}
  if(!state.currencies.some(c=>c.code===projectDraft.currency)){setError("Unsupported project contract currency.");return;}
  const existing=state.projects.find(p=>p.id===projectDraft.id);
  const obj:StudioProject={id:existing?.id??newId("sp"),name,clientId:customer.id,client:customer.name,contactEmail:customer.contactEmail,
    description:projectDraft.description.trim(),status:projectDraft.status,contractValueMinor:contract,currency:projectDraft.currency,fxRate:rate,
    startDate:projectDraft.startDate,deliveryDate:projectDraft.deliveryDate||undefined,maintenanceMonthlyMinor:maint,progress,createdAt:existing?.createdAt??new Date().toISOString()};
  hq.upsert("projects",obj);setSelectedProject(obj.id);setSelectedClient(null);setProjectDraft(null);setError("");
 };
 function removeRecord(){
  if(!deletePrompt)return;
  const {kind,id}=deletePrompt;
  if(kind==="client"&&!canDeleteClient(state,id)){setError("Client has linked projects. Reassign or remove those references first.");setDeletePrompt(null);return;}
  if(kind==="project"&&(state.transactions.some(t=>t.projectId===id)||state.recurring.some(r=>r.projectId===id)||state.tasks.some(t=>t.projectId===id)||state.milestones.some(m=>m.projectId===id))){
    setError("Project has linked finance entries, recurring rules or roadmap data. Change status instead to preserve history.");setDeletePrompt(null);return;
  }
  if(kind==="client"){hq.remove("clients",id);setSelectedClient(null)} else {hq.remove("projects",id);setSelectedProject(null)}
  setDeletePrompt(null);setError("");
 }
 const saveExport=()=>downloadCSV("ryzova-studio-demo-projects.csv",state.projects.map(p=>({
  project:p.name,client:linkedProjectClient(state,p)?.name??p.client,status:p.status,
  contract_minor:p.contractValueMinor,currency:p.currency,fx_rate:p.fxRate,
  recorded_revenue_LKR_minor:projectPerformance(state,p.id).finances.revenue,
  expenses_LKR_minor:projectPerformance(state,p.id).finances.expenses,
  outstanding_LKR_minor:projectPerformance(state,p.id).finances.outstanding,
  start_date:p.startDate,due_date:p.deliveryDate??"",progress:p.progress,
  label:"DEMO ONLY",
 })));
 return <div>
  <PageTitle eyebrow="Commercial / Ryzova Studio" title={project?"Project workspace":client?"Client workspace":"Studio management"}
   subtitle={project?"Delivery, client relationship, project costs and collections in one place.":client?"Client profile and all linked projects with company-wide ledger reconciliation.":"Your complete custom development pipeline, project delivery and client finance — fictional sample records."}
   action={<div className="flex flex-wrap gap-2">
    {(project||client)&&<button className={buttonSecondary} onClick={()=>{setSelectedProject(null);setSelectedClient(null)}}><ArrowLeft size={14}/> Back to Studio</button>}
    <button className={buttonSecondary} onClick={saveExport}><Download size={14}/> CSV</button>
    <button className={buttonPrimary} onClick={()=>{if(project){setProjectDraft(draftProject(state,project));setError("")} else if(client){setClientDraft(fromClient(client));setError("")} else {openCreateProject()}}}><Plus size={15}/> {project?"Edit project":client?"Edit client":"New project"}</button>
   </div>}/>
  {error&&!projectDraft&&!clientDraft&&<p role="alert" className="mb-4 rounded-xl border border-negative/30 bg-negative/5 px-4 py-3 text-xs text-negative">{error}</p>}
  {project?<>
   <Card className="bg-gradient-to-br from-card via-card to-gold/[.08] p-6 sm:p-7">
    <div className="flex flex-wrap justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap gap-2"><Status value={project.status}/><span className="text-xs text-muted-foreground">{linkedProjectClient(state,project)?.name??project.client}</span></div><h2 className="mt-3 font-display text-[34px]">{project.name}</h2><p className="mt-2 max-w-2xl text-sm text-muted-foreground">{project.description||"No description yet"}</p></div>
     <div className="flex flex-col gap-2"><select aria-label="Change project status" className={inputClass} value={project.status} onChange={e=>hq.upsert("projects",{...project,status:e.target.value as ProjectStatus})}>{PROJECT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select>
      <button className={buttonSecondary+" !h-9"} onClick={()=>{setProjectDraft(draftProject(state,project));setError("")}}><Pencil size={14}/> Edit details</button>
     </div></div>
    <div className="mt-6 flex justify-between gap-2 text-xs"><span className="text-muted-foreground">Delivery progress</span><span>{project.progress}%</span></div>
    <div className="mt-2 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-gold" style={{width:project.progress+"%"}}/></div>
    <div className="mt-5 flex flex-wrap gap-5 text-[11px] text-muted-foreground"><span>Start {fmtDate(project.startDate)}</span><span>Delivery {fmtDate(project.deliveryDate)}</span><span>Contract {formatMoney(project.contractValueMinor,project.currency)}</span></div>
   </Card>
   <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([
    ["Recorded revenue",current?.finances.revenue??0],["Recorded expenses",current?.finances.expenses??0],
    ["Net contribution",current?.finances.profit??0],["Outstanding invoices",current?.finances.outstanding??0],
   ] as const).map(([label,val])=><Card key={label} className="p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold">{displayMoney(state,val,true)}</p></Card>)}</div>
   <div className="my-4 grid gap-4 lg:grid-cols-2">
    <Card className="p-5"><CardTitle title="Contract & payments" subtitle="Recorded invoices and payments derive from the central Finance ledger."/>
     <div className="mt-4 space-y-3 text-xs">{([
      ["Contract value",current?.finances.contractReporting??0],["Received cash net of refunds",current?.finances.received??0],
      ["Pending / overdue",current?.finances.outstanding??0],["Not yet invoiced",current?.finances.unbilled??0],
     ] as const).map(([label,val])=><div key={label} className="flex justify-between gap-3"><span className="text-muted-foreground">{label}</span><strong>{displayMoney(state,val,true)}</strong></div>)}</div>
     <p className="mt-3 text-[10px] text-muted-foreground">This is a management estimate, not an invoice generator or independently verified receivables ledger.</p>
    </Card>
    <Card className="p-5"><CardTitle title="Client & delivery" subtitle="Customer contact and recurring maintenance commitments."/>
      <div className="mt-4 space-y-3 text-xs"><div className="flex justify-between"><span className="text-muted-foreground">Client</span><button className="font-medium text-gold hover:underline" onClick={()=>{const c=linkedProjectClient(state,project);if(c)showClient(c.id)}}>{linkedProjectClient(state,project)?.name??project.client}</button></div>
       <div className="flex justify-between"><span className="text-muted-foreground">Email</span><span>{project.contactEmail??"—"}</span></div>
       <div className="flex justify-between"><span className="text-muted-foreground">Monthly maintenance commitment</span><span className="font-medium">{formatMoney(project.maintenanceMonthlyMinor,project.currency)}</span></div>
       <div className="flex justify-between"><span className="text-muted-foreground">Open tasks</span><strong>{current?.pendingTasks??0}</strong></div>
      </div>
    </Card>
   </div>
   <Workstream state={state} scope={{projectId:project.id}}/>
   <div className="mt-4"><LinkedLedger state={state} context={{kind:"project",id:project.id}}/></div>
   <div className="mt-4 flex justify-end"><button className={buttonSecondary} onClick={()=>setDeletePrompt({kind:"project",id:project.id})}><Trash2 size={14}/> Delete unused project</button></div>
  </>:client?<>
   <Card className="bg-gradient-to-br from-card via-card to-gold/[.06] p-6 sm:p-8"><p className="text-[10px] uppercase tracking-[.2em] text-gold">Studio / Client profile</p><h2 className="mt-3 font-display text-[34px]">{client.name}</h2>
    <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">{client.contactEmail&&<a href={"mailto:"+client.contactEmail} className="hover:text-gold">{client.contactEmail}</a>}{client.contactPhone&&<span>{client.contactPhone}</span>}{client.website&&<a href={client.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-gold">{client.website}<ExternalLink size={12}/></a>}</div>
    {client.notes&&<p className="mt-4 text-xs leading-relaxed text-muted-foreground">{client.notes}</p>}
   </Card>
   <div className="mt-4 grid gap-3 sm:grid-cols-3">{([
    ["Client revenue",clientPerformance(state,client.id).revenue],["Client expenses",clientPerformance(state,client.id).expenses],["Net contribution",clientPerformance(state,client.id).profit]
   ] as const).map(([label,val])=><Card key={label} className="p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold">{displayMoney(state,val,true)}</p></Card>)}</div>
   <Card className="mt-4 p-6"><CardTitle title="Linked projects" subtitle="All contracts, pipeline and delivery records for this client."
    action={<button className={buttonPrimary} onClick={()=>{const d=draftProject(state);setProjectDraft({...d,clientId:client.id})}}><Plus size={14}/> New project</button>}/>
    <div className="mt-4 space-y-2">{projectsForClient(state,client).map(p=><button key={p.id} onClick={()=>showProject(p.id)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-border/70 p-3 text-left hover:border-gold/30"><span><span className="block text-xs font-semibold">{p.name}</span><span className="mt-1 block text-[10px] text-muted-foreground">{fmtDate(p.deliveryDate)} · {formatMoney(p.contractValueMinor,p.currency)}</span></span><Status value={p.status}/></button>)}
     {!projectsForClient(state,client).length&&<Empty title="No linked projects" detail="Create a Studio project to start tracking deliveries and payment records."/>}</div>
   </Card>
   <div className="mt-4 flex justify-end"><button className={buttonSecondary} onClick={()=>setDeletePrompt({kind:"client",id:client.id})}><Trash2 size={14}/> Delete unused client</button></div>
  </>:<>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([
      ["Period revenue",totals.period.revenue],["Period expenses",totals.period.expenses],["Net contribution",totals.period.profit],["Pending / overdue",totals.outstanding]
    ] as const).map(([label,val])=><Card key={label} className="p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-3 text-2xl font-semibold">{displayMoney(state,val,true)}</p></Card>)}</div>
   <div className="mt-4 grid gap-3 sm:grid-cols-2"><Card className="flex items-center justify-between p-5"><div><p className="text-xs text-muted-foreground">Active delivery / maintenance</p><p className="mt-2 text-2xl font-semibold">{totals.active}</p></div><FolderKanban size={21} className="text-gold"/></Card>
    <Card className="flex items-center justify-between p-5"><div><p className="text-xs text-muted-foreground">Open leads & proposals</p><p className="mt-2 text-2xl font-semibold">{totals.pipeline}</p></div><BriefcaseBusiness size={21} className="text-gold"/></Card></div>
   <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
    <div role="tablist" className="flex flex-wrap gap-2">{(["projects","pipeline","clients"] as const).map(p=><button role="tab" aria-selected={page===p} key={p} onClick={()=>setPage(p)} className={(page===p?buttonPrimary:buttonSecondary)+" !h-9 capitalize"}>{p==="projects"?"All projects":p==="pipeline"?"Pipeline":"Clients"}</button>)}</div>
    {page==="clients"?<button className={buttonSecondary} onClick={()=>{setClientDraft(blankClient());setError("")}}><Plus size={14}/> New client</button>:
     <div className="flex flex-wrap gap-2"><div className="relative"><Search size={14} className="absolute left-3 top-3 text-muted-foreground"/><input aria-label="Search Studio projects" className={inputClass+" !w-[220px] pl-9"} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search projects..."/></div><select aria-label="Studio project status filter" value={status} onChange={e=>setStatus(e.target.value)} className={inputClass+" !w-[150px]"}><option value="all">All statuses</option>{PROJECT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></div>}
   </div>
   {page==="clients"?<div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{state.clients.map(c=>{const stats=clientPerformance(state,c.id);return <button key={c.id} onClick={()=>showClient(c.id)} className="rounded-[22px] border border-border/70 bg-card/70 p-5 text-left transition hover:border-gold/40">
     <div className="flex justify-between gap-3"><Users size={20} className="text-gold"/><span className="text-[10px] text-muted-foreground">{stats.projects.length} projects</span></div><h3 className="mt-4 text-base font-semibold">{c.name}</h3><p className="mt-1 truncate text-xs text-muted-foreground">{c.contactEmail??"No email provided"}</p>
     <div className="mt-5 flex justify-between border-t border-border/60 pt-4 text-xs"><span className="text-muted-foreground">Recorded revenue</span><strong>{displayMoney(state,stats.revenue,true)}</strong></div><div className="mt-3 flex justify-end gap-1 text-xs text-gold">Open client <ChevronRight size={15}/></div>
    </button>})}</div>:page==="pipeline"?<div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-4">{Object.entries(statusGroups).map(([group,statuses])=><Card className="p-4" key={group}><h3 className="text-sm font-semibold">{group} <span className="ml-2 text-xs text-muted-foreground">{sorted.filter(p=>statuses.includes(p.status)).length}</span></h3><div className="mt-4 space-y-2">{sorted.filter(p=>statuses.includes(p.status)).map(p=><div key={p.id} className="rounded-xl border border-border/60 bg-background/50 p-3"><button onClick={()=>showProject(p.id)} className="block w-full text-left text-xs font-semibold hover:text-gold">{p.name}</button><p className="mt-1 truncate text-[10px] text-muted-foreground">{linkedProjectClient(state,p)?.name??p.client}</p><select aria-label={"Pipeline status "+p.name} className={inputClass+" mt-3 !h-8 !text-[11px]"} value={p.status} onChange={e=>hq.upsert("projects",{...p,status:e.target.value as ProjectStatus})}>{PROJECT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></div>)}
      {!sorted.some(p=>statuses.includes(p.status))&&<p className="py-6 text-center text-xs text-muted-foreground">No projects</p>}</div>
    </Card>)}</div>:
    <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{sorted.map(p=>{const perf=projectPerformance(state,p.id);return <button key={p.id} onClick={()=>showProject(p.id)} className="group rounded-[22px] border border-border/70 bg-card/70 p-5 text-left transition hover:-translate-y-0.5 hover:border-gold/40">
      <div className="flex items-start justify-between gap-2"><span className="grid h-10 w-10 place-items-center rounded-xl border border-gold/20 bg-gold/10 text-gold"><FolderKanban size={19}/></span><Status value={p.status}/></div>
      <h3 className="mt-4 text-base font-semibold">{p.name}</h3><p className="mt-1 truncate text-xs text-muted-foreground">{linkedProjectClient(state,p)?.name??p.client}</p>
      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border/60 pt-4"><div><p className="text-[10px] text-muted-foreground">Revenue</p><p className="mt-1 text-sm font-semibold">{displayMoney(state,perf.finances.revenue,true)}</p></div><div><p className="text-[10px] text-muted-foreground">Outstanding</p><p className="mt-1 text-sm font-semibold text-gold">{displayMoney(state,perf.finances.outstanding,true)}</p></div></div>
      <div className="mt-4 flex justify-between text-[10px] text-muted-foreground"><span>Delivery progress</span><span>{p.progress}%</span></div><div className="mt-2 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-gold" style={{width:p.progress+"%"}}/></div><div className="mt-4 flex items-center justify-end text-xs text-gold">Project workspace <ChevronRight size={15}/></div>
    </button>})}</div>}
   {!filtered.length&&page!=="clients"&&<div className="mt-4"><Empty title="No matching Studio projects" detail="Adjust filters or create a new project." /></div>}
  </>}
  {projectDraft&&<div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#020B18]/80 p-4" onMouseDown={e=>{if(e.currentTarget===e.target)setProjectDraft(null)}}>
    <div role="dialog" aria-modal="true" aria-labelledby="studio-project-editor" className="my-auto max-h-[92vh] w-full max-w-2xl overflow-auto rounded-[24px] border border-border bg-card p-5 shadow-2xl sm:p-7">
      <div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-widest text-gold">Ryzova Studio</p><h3 id="studio-project-editor" className="mt-1 text-xl font-semibold">{projectDraft.id?"Edit project":"New client project"}</h3></div><button aria-label="Close project form" onClick={()=>setProjectDraft(null)}><X size={18}/></button></div>
      <form onSubmit={saveProject} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><FormField label="Project name"><input className={inputClass} required maxLength={110} value={projectDraft.name} onChange={e=>setProjectDraft({...projectDraft,name:e.target.value})}/></FormField></div>
        <FormField label="Client"><select required className={inputClass} value={projectDraft.clientId} onChange={e=>setProjectDraft({...projectDraft,clientId:e.target.value})}><option value="">Select a client</option>{state.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></FormField>
        <FormField label="Status"><select className={inputClass} value={projectDraft.status} onChange={e=>setProjectDraft({...projectDraft,status:e.target.value as ProjectStatus})}>{PROJECT_STATUSES.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></FormField>
        <FormField label="Contract value"><input required className={inputClass} inputMode="decimal" value={projectDraft.contractValue} onChange={e=>setProjectDraft({...projectDraft,contractValue:e.target.value})}/></FormField>
        <FormField label="Contract currency"><select className={inputClass} value={projectDraft.currency} onChange={e=>{const currency=e.target.value;setProjectDraft({...projectDraft,currency,fxRate:String(rateForDate(state,currency,state.reportingCurrency,projectDraft.startDate)??"")})}}>{state.currencies.map(c=><option key={c.code} value={c.code}>{c.code}</option>)}</select></FormField>
        <FormField label="Start date"><input className={inputClass} type="date" required value={projectDraft.startDate} onChange={e=>{const date=e.target.value;setProjectDraft({...projectDraft,startDate:date,fxRate:String(rateForDate(state,projectDraft.currency,state.reportingCurrency,date)??"")})}}/></FormField>
        <FormField label="Delivery date"><input className={inputClass} type="date" value={projectDraft.deliveryDate} onChange={e=>setProjectDraft({...projectDraft,deliveryDate:e.target.value})}/></FormField>
        <FormField label={"Historical rate to "+state.reportingCurrency}><input className={inputClass} type="number" required min="0.000001" step="any" disabled={projectDraft.currency===state.reportingCurrency} value={projectDraft.fxRate} onChange={e=>setProjectDraft({...projectDraft,fxRate:e.target.value})}/></FormField>
        <FormField label="Monthly maintenance commitment"><input className={inputClass} inputMode="decimal" value={projectDraft.maintenanceMonthly} onChange={e=>setProjectDraft({...projectDraft,maintenanceMonthly:e.target.value})}/></FormField>
        <FormField label="Progress (%)"><input className={inputClass} type="number" min="0" max="100" value={projectDraft.progress} onChange={e=>setProjectDraft({...projectDraft,progress:e.target.value})}/></FormField>
        <div className="sm:col-span-2"><FormField label="Description"><textarea rows={3} className={inputClass+" !h-auto py-2"} value={projectDraft.description} onChange={e=>setProjectDraft({...projectDraft,description:e.target.value})}/></FormField></div>
        <p className="text-[11px] leading-relaxed text-muted-foreground sm:col-span-2">Contract value is a forecast, not actual revenue. Only linked ledger entries count in financial reporting. Demo records stay in this browser.</p>
        {error&&<p role="alert" className="text-xs text-negative sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={buttonSecondary} onClick={()=>setProjectDraft(null)}>Cancel</button><button type="submit" className={buttonPrimary}><Check size={14}/> Save project</button></div>
      </form>
    </div>
   </div>}
  {clientDraft&&<div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#020B18]/80 p-4" onMouseDown={e=>{if(e.currentTarget===e.target)setClientDraft(null)}}>
   <div role="dialog" aria-modal="true" aria-labelledby="studio-client-editor" className="w-full max-w-xl overflow-auto rounded-[24px] border border-border bg-card p-5 sm:p-7">
    <div className="mb-5 flex justify-between gap-3"><h3 id="studio-client-editor" className="text-xl font-semibold">{clientDraft.id?"Edit Studio client":"New Studio client"}</h3><button onClick={()=>setClientDraft(null)} aria-label="Close client editor"><X size={18}/></button></div>
    <form className="space-y-3" onSubmit={saveClient}><FormField label="Client or company name"><input className={inputClass} required maxLength={100} value={clientDraft.name} onChange={e=>setClientDraft({...clientDraft,name:e.target.value})}/></FormField>
     <div className="grid gap-3 sm:grid-cols-2"><FormField label="Email"><input className={inputClass} type="email" value={clientDraft.contactEmail} onChange={e=>setClientDraft({...clientDraft,contactEmail:e.target.value})}/></FormField>
      <FormField label="Contact phone"><input className={inputClass} value={clientDraft.contactPhone} onChange={e=>setClientDraft({...clientDraft,contactPhone:e.target.value})}/></FormField></div>
     <FormField label="Website (HTTPS)"><input className={inputClass} type="url" placeholder="https://" value={clientDraft.website} onChange={e=>setClientDraft({...clientDraft,website:e.target.value})}/></FormField>
     <FormField label="Internal notes"><textarea rows={3} className={inputClass+" !h-auto py-2"} value={clientDraft.notes} onChange={e=>setClientDraft({...clientDraft,notes:e.target.value})}/></FormField>
     <p className="text-[11px] text-muted-foreground">Fictional demo data only — do not enter real client contact information yet.</p>
     {error&&<p role="alert" className="text-xs text-negative">{error}</p>}
     <div className="flex justify-end gap-2"><button type="button" className={buttonSecondary} onClick={()=>setClientDraft(null)}>Cancel</button><button type="submit" className={buttonPrimary}>Save client</button></div>
    </form>
   </div>
  </div>}
  {deletePrompt&&<div className="fixed inset-0 z-[90] grid place-items-center bg-[#020B18]/80 p-4"><div role="alertdialog" aria-modal="true" aria-labelledby="studio-delete" className="w-full max-w-sm rounded-xl border border-border bg-card p-6"><h2 id="studio-delete" className="font-semibold">Delete unused {deletePrompt.kind}?</h2><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Deletion is blocked if this record has linked projects, transactions, recurring finance, milestones or tasks. Set project status to Cancelled instead if you want to preserve history.</p><div className="mt-5 flex justify-end gap-2"><button className={buttonSecondary} onClick={()=>setDeletePrompt(null)}>Cancel</button><button className={buttonPrimary} onClick={removeRecord}><Trash2 size={14}/> Delete</button></div></div></div>}
 </div>;
}
