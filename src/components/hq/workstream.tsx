import { useState, type FormEvent } from "react";
import { CalendarDays, CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react";
import type { HQState, Milestone, MilestoneStatus, Priority, Task, TaskKind, TaskStatus } from "@/lib/hq/types";
import { fmtDate, todayISO } from "@/lib/hq/dates";
import { hq, newId } from "@/lib/hq/store";
import { validDate } from "@/lib/hq/portfolio";
import { Card, CardTitle, Empty, FormField, inputClass, Status, buttonPrimary, buttonSecondary } from "./shared";

type Scope = { productId:string; projectId?:never } | { projectId:string;productId?:never };
type MilestoneDraft={id?:string;title:string;date:string;status:MilestoneStatus;description:string};
type TaskDraft={id?:string;title:string;status:TaskStatus;kind:TaskKind;priority:Priority;dueDate:string;description:string};
const milestoneDefaults=():MilestoneDraft=>({title:"",date:todayISO(),status:"planned",description:""});
const taskDefaults=():TaskDraft=>({title:"",status:"todo",kind:"task",priority:"medium",dueDate:todayISO(),description:""});
export function Workstream({state,scope}:{state:HQState;scope:Scope}) {
 const [milestoneDraft,setMilestoneDraft]=useState<MilestoneDraft|null>(null);
 const [taskDraft,setTaskDraft]=useState<TaskDraft|null>(null);
 const [error,setError]=useState("");
 const [deleteId,setDeleteId]=useState<{collection:"tasks"|"milestones";id:string}|null>(null);
 const milestones=state.milestones.filter(m=>scope.productId?m.productId===scope.productId:m.projectId===scope.projectId).sort((a,b)=>a.date.localeCompare(b.date));
 const tasks=state.tasks.filter(t=>scope.productId?t.productId===scope.productId:t.projectId===scope.projectId).sort((a,b)=>a.status==="done"?1:b.status==="done"?-1:(a.dueDate??"9999").localeCompare(b.dueDate??"9999"));
 const links=scope.productId?{productId:scope.productId}:{projectId:scope.projectId};
 function saveMilestone(e:FormEvent){e.preventDefault();if(!milestoneDraft)return;
  const title=milestoneDraft.title.trim();
  if(!title||title.length>160||!validDate(milestoneDraft.date)){setError("Enter a title (up to 160 characters) and a valid milestone date.");return;}
  const old=state.milestones.find(m=>m.id===milestoneDraft.id);
  const next:Milestone={id:old?.id??newId("ms"),title,date:milestoneDraft.date,status:milestoneDraft.status,description:milestoneDraft.description.trim()||undefined,...links};
  hq.upsert("milestones",next);setMilestoneDraft(null);setError("");
 }
 function saveTask(e:FormEvent){e.preventDefault();if(!taskDraft)return;
  const title=taskDraft.title.trim();
  if(!title||title.length>160||(taskDraft.dueDate&&!validDate(taskDraft.dueDate))){setError("Enter a title (up to 160 characters) and a valid optional due date.");return;}
  const old=state.tasks.find(t=>t.id===taskDraft.id);
  const next:Task={id:old?.id??newId("task"),title,description:taskDraft.description.trim()||undefined,dueDate:taskDraft.dueDate||undefined,
   status:taskDraft.status,kind:taskDraft.kind,priority:taskDraft.priority,createdAt:old?.createdAt??new Date().toISOString(),...links};
  hq.upsert("tasks",next);setTaskDraft(null);setError("");
 }
 return <div className="grid gap-4 xl:grid-cols-2">
  <Card className="p-5 sm:p-6">
   <CardTitle title="Roadmap & milestones" subtitle="Track planned, active, risky and completed releases or delivery checkpoints."
     action={<button className={buttonSecondary+" !h-8 !px-3 !text-xs"} onClick={()=>{setMilestoneDraft(milestoneDefaults());setError("")}}><Plus size={14}/> Milestone</button>}/>
   <div className="mt-5 space-y-2">
    {milestones.map(m=><div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/30 p-3">
      <div className="min-w-0"><p className="truncate text-xs font-medium">{m.title}</p><p className="mt-1 text-[11px] text-muted-foreground">{fmtDate(m.date)}{m.description?" · "+m.description:""}</p><div className="mt-2"><Status value={m.status}/></div></div>
      <div className="flex shrink-0 gap-1"><button title="Edit milestone" aria-label={"Edit milestone "+m.title} className="rounded-lg p-1.5 text-muted-foreground hover:text-gold" onClick={()=>{setMilestoneDraft({id:m.id,title:m.title,date:m.date,status:m.status,description:m.description??""});setError("")}}><Pencil size={14}/></button><button title="Delete milestone" aria-label={"Delete milestone "+m.title} className="rounded-lg p-1.5 text-muted-foreground hover:text-negative" onClick={()=>setDeleteId({collection:"milestones",id:m.id})}><Trash2 size={14}/></button></div>
    </div>)}{!milestones.length&&<Empty title="No milestones yet" detail="Add the next launch, review or delivery checkpoint."/>}
   </div>
   {milestoneDraft&&<form onSubmit={saveMilestone} className="mt-5 space-y-3 rounded-xl border border-gold/20 bg-background/30 p-4">
     <div className="flex justify-between gap-3"><p className="text-xs font-semibold">{milestoneDraft.id?"Edit milestone":"New milestone"}</p><button aria-label="Close milestone editor" onClick={()=>setMilestoneDraft(null)} type="button"><X size={15}/></button></div>
     <FormField label="Milestone title"><input className={inputClass} maxLength={160} required value={milestoneDraft.title} onChange={e=>setMilestoneDraft({...milestoneDraft,title:e.target.value})}/></FormField>
     <div className="grid gap-3 sm:grid-cols-2"><FormField label="Target date"><input className={inputClass} type="date" required value={milestoneDraft.date} onChange={e=>setMilestoneDraft({...milestoneDraft,date:e.target.value})}/></FormField>
      <FormField label="Status"><select className={inputClass} value={milestoneDraft.status} onChange={e=>setMilestoneDraft({...milestoneDraft,status:e.target.value as MilestoneStatus})}><option value="planned">Planned</option><option value="in_progress">In progress</option><option value="at_risk">At risk</option><option value="done">Done</option></select></FormField></div>
     <FormField label="Details (optional)"><input className={inputClass} maxLength={300} value={milestoneDraft.description} onChange={e=>setMilestoneDraft({...milestoneDraft,description:e.target.value})}/></FormField>
     <button type="submit" className={buttonPrimary}>Save milestone</button>
   </form>}
  </Card>
  <Card className="p-5 sm:p-6">
   <CardTitle title="Linked tasks" subtitle="Development, delivery, bugs, launches and maintenance work."
    action={<button className={buttonSecondary+" !h-8 !px-3 !text-xs"} onClick={()=>{setTaskDraft(taskDefaults());setError("")}}><Plus size={14}/> Task</button>}/>
   <div className="mt-5 space-y-2">{tasks.map(t=><div key={t.id} className="flex items-center gap-2 rounded-xl border border-border/70 bg-background/30 p-3">
     <button aria-label={t.status==="done"?"Mark task as to do":"Mark task done"} title={t.status==="done"?"Reopen":"Complete"} onClick={()=>hq.upsert("tasks",{...t,status:t.status==="done"?"todo":"done"})} className={t.status==="done"?"text-positive":"text-muted-foreground hover:text-gold"}><CheckCircle2 size={18}/></button>
     <div className="min-w-0 flex-1"><p className={"truncate text-xs font-medium "+(t.status==="done"?"text-muted-foreground line-through":"")}>{t.title}</p><p className="mt-1 text-[10px] text-muted-foreground">{fmtDate(t.dueDate)} · {t.priority} · {t.kind.replaceAll("_"," ")}</p></div>
     <select title={"Task status for "+t.title} aria-label={"Task status for "+t.title} className="max-w-24 rounded-lg border border-border bg-card px-1 py-1 text-[10px]" value={t.status} onChange={e=>hq.upsert("tasks",{...t,status:e.target.value as TaskStatus})}><option value="todo">To do</option><option value="in_progress">Working</option><option value="blocked">Blocked</option><option value="done">Done</option></select>
     <button aria-label={"Edit task "+t.title} onClick={()=>{setTaskDraft({id:t.id,title:t.title,status:t.status,kind:t.kind,priority:t.priority,dueDate:t.dueDate??"",description:t.description??""});setError("")}} className="text-muted-foreground hover:text-gold"><Pencil size={14}/></button>
     <button aria-label={"Delete task "+t.title} onClick={()=>setDeleteId({collection:"tasks",id:t.id})} className="text-muted-foreground hover:text-negative"><Trash2 size={14}/></button>
   </div>)}{!tasks.length&&<Empty title="No linked tasks" detail="Add the next priority, bug or launch task."/>}</div>
   {taskDraft&&<form onSubmit={saveTask} className="mt-5 space-y-3 rounded-xl border border-gold/20 bg-background/30 p-4">
     <div className="flex justify-between gap-3"><p className="text-xs font-semibold">{taskDraft.id?"Edit task":"New task"}</p><button type="button" aria-label="Close task editor" onClick={()=>setTaskDraft(null)}><X size={15}/></button></div>
     <FormField label="Task title"><input className={inputClass} maxLength={160} required value={taskDraft.title} onChange={e=>setTaskDraft({...taskDraft,title:e.target.value})}/></FormField>
     <div className="grid gap-3 sm:grid-cols-2">
      <FormField label="Due date"><input className={inputClass} type="date" value={taskDraft.dueDate} onChange={e=>setTaskDraft({...taskDraft,dueDate:e.target.value})}/></FormField>
      <FormField label="Status"><select className={inputClass} value={taskDraft.status} onChange={e=>setTaskDraft({...taskDraft,status:e.target.value as TaskStatus})}><option value="todo">To do</option><option value="in_progress">Working</option><option value="blocked">Blocked</option><option value="done">Done</option></select></FormField>
      <FormField label="Priority"><select className={inputClass} value={taskDraft.priority} onChange={e=>setTaskDraft({...taskDraft,priority:e.target.value as Priority})}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></FormField>
      <FormField label="Type"><select className={inputClass} value={taskDraft.kind} onChange={e=>setTaskDraft({...taskDraft,kind:e.target.value as TaskKind})}><option value="task">Task</option><option value="bug">Bug</option><option value="launch">Launch</option><option value="maintenance">Maintenance</option></select></FormField>
     </div>
     <FormField label="Notes (optional)"><textarea rows={2} className={inputClass+" !h-auto py-2"} value={taskDraft.description} onChange={e=>setTaskDraft({...taskDraft,description:e.target.value})}/></FormField>
     <button className={buttonPrimary} type="submit">Save task</button>
   </form>}
  </Card>
  {(error||deleteId)&&<div className="xl:col-span-2">
    {error&&<p role="alert" className="mb-3 text-xs text-negative">{error}</p>}
    {deleteId&&<div role="alertdialog" aria-modal="true" aria-label="Confirm removal" className="rounded-xl border border-negative/30 bg-card p-4 text-xs"><p>Delete this demo {deleteId.collection==="tasks"?"task":"milestone"}? Linked financial records are not affected.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setDeleteId(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove(deleteId.collection,deleteId.id);setDeleteId(null)}}>Delete</button></div></div>}
  </div>}
 </div>;
}
