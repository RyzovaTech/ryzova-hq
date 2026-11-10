import { useState, type FormEvent, type ReactNode } from "react";
import { Activity, AlarmClock, AlertTriangle, ArrowUpRight, BookOpen, Check, ClipboardList, Download, ExternalLink, Link2, Pencil, Plus, RefreshCw, Save, Settings2, ShieldAlert, Trash2, X } from "lucide-react";
import { addDays } from "date-fns";
import { hq, isCloudMode, newId } from "@/lib/hq/store";
import { fmtDate, parse, todayISO, toISO } from "@/lib/hq/dates";
import { downloadCSV } from "@/lib/hq/csv";
import { dateValid, dueReminders, founderDailyBrief, isoWeekStart, newOperatingReview, operationSignals, operationsCSVRows, validExternalReference } from "@/lib/hq/founder-ops";
import type { Goal, HQAutomationRule, HQIntegrationReference, HQOperatingReview, HQReminder, HQState, Note, Priority, QuickLink, Task, TaskKind, TaskStatus } from "@/lib/hq/types";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, PageTitle, Status, buttonPrimary, buttonSecondary } from "./shared";

type Tab="today"|"tasks"|"planning"|"reviews"|"rules"|"connections";
const tabLabels:{id:Tab;label:string}[]=[
 {id:"today",label:"Today"},{id:"tasks",label:"Tasks & reminders"},{id:"planning",label:"Goals & notes"},
 {id:"reviews",label:"Weekly reviews"},{id:"rules",label:"Automation rules"},{id:"connections",label:"Integrations"},
];
const priorityRank:Record<Priority,number>={urgent:0,high:1,medium:2,low:3};
const freshTask=():Task=>({id:"",title:"",description:"",status:"todo",priority:"medium",kind:"task",dueDate:todayISO(),createdAt:""});
const freshReminder=():HQReminder=>({id:"",title:"",dueDate:todayISO(),priority:"medium",completed:false,details:"",createdAt:""});
const freshNote=():Note=>({id:"",title:"",body:"",pinned:false,createdAt:""});
const freshGoal=():Goal=>({id:"",title:"",period:"weekly",progress:0});
const freshLink=():QuickLink=>({id:"",label:"",url:""});
const freshIntegration=():HQIntegrationReference=>({id:"",provider:"github",label:"",url:"",notes:"",manualHealth:"unknown",createdAt:""});
const safeHttp=(value:string)=>{
 try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&Boolean(u.hostname)}catch{return false}
};
export function FounderWorkspace({state,go}:{state:HQState;go:(p:string)=>void}){
 const [tab,setTab]=useState<Tab>("today");
 const [taskDraft,setTaskDraft]=useState<Task|null>(null);
 const [reminderDraft,setReminderDraft]=useState<HQReminder|null>(null);
 const [goalDraft,setGoalDraft]=useState<Goal|null>(null);
 const [noteDraft,setNoteDraft]=useState<Note|null>(null);
 const [linkDraft,setLinkDraft]=useState<QuickLink|null>(null);
 const [integrationDraft,setIntegrationDraft]=useState<HQIntegrationReference|null>(null);
 const [error,setError]=useState("");
 const [confirm,setConfirm]=useState<{type:"tasks"|"reminders"|"goals"|"notes"|"links"|"operatingReviews"|"integrationReferences";id:string}|null>(null);
 const [week,setWeek]=useState(isoWeekStart(todayISO()));
 const [wins,setWins]=useState("");
 const [challenges,setChallenges]=useState("");
 const [nextFocus,setNextFocus]=useState("");
 const today=todayISO();
 const briefing=founderDailyBrief(state,today);
 const signals=operationSignals(state,today);
 const existingReview=state.operatingReviews.find(r=>r.weekStart===week);
 const sortedTasks=[...state.tasks].sort((a,b)=>a.status==="done"?1:b.status==="done"?-1:priorityRank[a.priority]-priorityRank[b.priority]||(a.dueDate??"9999").localeCompare(b.dueDate??"9999"));
 const setFailure=(msg:string)=>setError(msg);
 const resetError=()=>setError("");

 function saveTask(e:FormEvent){e.preventDefault();if(!taskDraft)return;
  if(!taskDraft.title.trim()||taskDraft.title.trim().length>150||(taskDraft.dueDate&&!dateValid(taskDraft.dueDate))){setFailure("Task needs a title and valid optional due date.");return;}
  if(taskDraft.productId&&!state.products.some(p=>p.id===taskDraft.productId)){setFailure("Choose a valid product.");return;}
  if(taskDraft.projectId&&!state.projects.some(p=>p.id===taskDraft.projectId)){setFailure("Choose a valid Studio project.");return;}
  if(taskDraft.projectId&&taskDraft.productId){setFailure("Link to product or Studio project, not both.");return;}
  hq.upsert("tasks",{...taskDraft,id:taskDraft.id||newId("task"),title:taskDraft.title.trim(),createdAt:taskDraft.createdAt||new Date().toISOString()});
  setTaskDraft(null);resetError();
 }
 function saveReminder(e:FormEvent){e.preventDefault();if(!reminderDraft)return;
  if(!reminderDraft.title.trim()||reminderDraft.title.trim().length>150||!dateValid(reminderDraft.dueDate)){setFailure("Enter a reminder title and valid due date.");return;}
  if(reminderDraft.snoozedUntil&&!dateValid(reminderDraft.snoozedUntil)){setFailure("Enter a valid snooze date.");return;}
  if(reminderDraft.productId&&!state.products.some(p=>p.id===reminderDraft.productId)){setFailure("Choose a valid product.");return;}
  if(reminderDraft.projectId&&!state.projects.some(p=>p.id===reminderDraft.projectId)){setFailure("Choose a valid project.");return;}
  if(reminderDraft.productId&&reminderDraft.projectId){setFailure("Link to product or project, not both.");return;}
  hq.upsert("reminders",{...reminderDraft,title:reminderDraft.title.trim(),id:reminderDraft.id||newId("rem"),createdAt:reminderDraft.createdAt||new Date().toISOString()});
  setReminderDraft(null);resetError();
 }
 function saveGoal(e:FormEvent){e.preventDefault();if(!goalDraft)return;
  if(!goalDraft.title.trim()||goalDraft.title.length>160||!Number.isInteger(goalDraft.progress)||goalDraft.progress<0||goalDraft.progress>100){setFailure("Goal needs a title and progress between 0 and 100.");return;}
  hq.upsert("goals",{...goalDraft,id:goalDraft.id||newId("goal"),title:goalDraft.title.trim()});setGoalDraft(null);resetError();
 }
 function saveNote(e:FormEvent){e.preventDefault();if(!noteDraft)return;
  if(!noteDraft.title.trim()||noteDraft.title.length>120||noteDraft.body.length>10000){setFailure("Note title must be 1–120 characters; body max 10,000.");return;}
  hq.upsert("notes",{...noteDraft,id:noteDraft.id||newId("note"),title:noteDraft.title.trim(),createdAt:noteDraft.createdAt||new Date().toISOString()});setNoteDraft(null);resetError();
 }
 function saveLink(e:FormEvent){e.preventDefault();if(!linkDraft)return;
  if(!linkDraft.label.trim()||linkDraft.label.length>90||!safeHttp(linkDraft.url)){setFailure("Provide a label and HTTPS link without secrets or query tokens.");return;}
  hq.upsert("links",{...linkDraft,id:linkDraft.id||newId("link"),label:linkDraft.label.trim()});setLinkDraft(null);resetError();
 }
 function saveIntegration(e:FormEvent){e.preventDefault();if(!integrationDraft)return;
  if(!integrationDraft.label.trim()||integrationDraft.label.length>90||!validExternalReference(integrationDraft.provider,integrationDraft.url)){
    setFailure("Provide a label and approved GitHub repository or Vercel URL (HTTPS, without token/query).");return;
  }
  if(integrationDraft.productId&&!state.products.some(p=>p.id===integrationDraft.productId)){setFailure("Choose a valid product.");return;}
  if(state.integrationReferences.some(r=>r.id!==integrationDraft.id&&r.provider===integrationDraft.provider&&r.url===integrationDraft.url)){
    setFailure("This manual reference is already tracked.");return;
  }
  hq.upsert("integrationReferences",{...integrationDraft,id:integrationDraft.id||newId("integration"),label:integrationDraft.label.trim(),
   notes:integrationDraft.notes?.slice(0,500),createdAt:integrationDraft.createdAt||new Date().toISOString()});
  setIntegrationDraft(null);resetError();
 }
 function manualFollowUp(signalKey:string){
  const signal=signals.find(x=>x.key===signalKey);if(!signal)return;
  const old=state.reminders.find(r=>r.sourceKey===signal.key);
  if(old){setTab("tasks");setReminderDraft({...old});resetError();return;}
  hq.upsert("reminders",{id:newId("rem"),title:signal.title,dueDate:signal.dueDate&&signal.dueDate>today?signal.dueDate:today,
   priority:signal.severity==="urgent"?"urgent":signal.severity==="watch"?"high":"medium",completed:false,
   details:"Manually created from in-app rule: "+signal.detail,sourceKey:signal.key,createdAt:new Date().toISOString()});
 }
 function saveReview(e:FormEvent){e.preventDefault();
  if(!dateValid(week)||week!==isoWeekStart(week)){setFailure("Choose a valid week starting Monday.");return;}
  if(!wins.trim()&&!challenges.trim()&&!nextFocus.trim()){setFailure("Record at least one win, risk or next action.");return;}
  if([wins,challenges,nextFocus].some(x=>x.length>4000)){setFailure("Each weekly review section is limited to 4,000 characters.");return;}
  const snapshot=newOperatingReview(state,week,{wins,challenges,nextFocus},existingReview?.id??newId("review"),existingReview?.createdAt??new Date().toISOString());
  hq.upsert("operatingReviews",snapshot);resetError();
 }
 function startReview(r:HQOperatingReview){setWeek(r.weekStart);setWins(r.wins);setChallenges(r.challenges);setNextFocus(r.nextFocus);resetError()}
 const warning=isCloudMode()?"Owner cloud workspace. In-app rules evaluate only while HQ is open; no email/push or background jobs.":"Fictional demo operations. Rules work only while HQ is open; no email, push or background jobs.";
 return <div>
  <PageTitle eyebrow="Founder / Operating system" title="Founder Desk" subtitle="Daily priorities, follow-ups, weekly decisions and clear integration readiness — without unnecessary complexity."
   action={<div className="flex flex-wrap gap-2"><button className={buttonSecondary} onClick={()=>downloadCSV("ryzova-hq-operations-demo.csv",operationsCSVRows(state))}><Download size={14}/> Export tasks</button><button className={buttonPrimary} onClick={()=>{setTab("tasks");setTaskDraft(freshTask());resetError()}}><Plus size={15}/> New task</button></div>}/>
  <div className="mb-5 flex flex-wrap gap-2" role="tablist">{tabLabels.map(t=><button key={t.id} role="tab" aria-selected={tab===t.id} onClick={()=>{setTab(t.id);resetError()}} className={(tab===t.id?buttonPrimary:buttonSecondary)+" !h-9 !px-3 !text-xs"}>{t.label}</button>)}</div>
  <p className="mb-5 rounded-xl border border-gold/20 bg-gold/[.05] px-4 py-3 text-[11px] text-muted-foreground"><ShieldAlert className="mr-2 inline text-gold" size={14}/>{warning}</p>
  {error&&<p role="alert" className="mb-4 rounded-lg border border-negative/30 p-3 text-xs text-negative">{error}</p>}
  {tab==="today"&&<>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([
    ["Open tasks",briefing.openTasks],["Overdue tasks",briefing.overdueTasks],
    ["Blocked tasks",briefing.blockedTasks],["Due reminders",briefing.reminders.length],
   ] as const).map(([label,n])=><Card key={label} className="p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold">{n}</p></Card>)}</div>
   <div className="mt-4 grid gap-4 lg:grid-cols-2">
    <Card className="p-5 sm:p-6"><CardTitle title="Today's reminders" subtitle="Due or snoozed reminders are visible when you open HQ." action={<button className={buttonSecondary+" !h-8 !text-xs"} onClick={()=>{setTab("tasks");setReminderDraft(freshReminder())}}><Plus size={13}/> Reminder</button>}/>
     <div className="mt-4 space-y-2">{briefing.reminders.slice(0,8).map(r=><div className="flex items-center gap-3 rounded-xl border border-border/70 p-3" key={r.id}>
       <button aria-label={"Complete reminder "+r.title} onClick={()=>hq.upsert("reminders",{...r,completed:true})} className="text-muted-foreground hover:text-positive"><Check size={16}/></button>
       <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{r.title}</p><p className="text-[10px] text-muted-foreground">{fmtDate(r.snoozedUntil??r.dueDate)} · {r.priority}</p></div>
       <button className={buttonSecondary+" !h-8 !px-2 !text-[10px]"} onClick={()=>hq.upsert("reminders",{...r,snoozedUntil:toISO(addDays(parse(today),1))})}>Snooze 1d</button>
      </div>)}{!briefing.reminders.length&&<Empty title="No reminders due" detail="Create a reminder or turn an alert into a personal follow-up."/>}</div>
    </Card>
    <Card className="p-5 sm:p-6"><CardTitle title="Attention queue" subtitle={signals.length+" in-app rule results; not delivered notifications."}/>
      <div className="mt-4 space-y-2">{signals.slice(0,9).map(x=><div key={x.key} className="rounded-xl border border-border/70 p-3"><div className="flex items-start gap-3">
        <AlertTriangle size={16} className={x.severity==="urgent"?"shrink-0 text-negative":"shrink-0 text-gold"}/>
        <div className="min-w-0 flex-1"><p className="text-xs font-medium">{x.title}</p><p className="mt-1 text-[11px] text-muted-foreground">{x.detail}</p></div>
        <button disabled={state.reminders.some(r=>r.sourceKey===x.key)} className={buttonSecondary+" !h-8 !px-2 !text-[10px] disabled:opacity-40"} onClick={()=>manualFollowUp(x.key)}>{state.reminders.some(r=>r.sourceKey===x.key)?"Tracked":"Add reminder"}</button>
       </div></div>)}{!signals.length&&<Empty title="No rule signals" detail="Only known demo records and enabled rules are checked while HQ is open."/>}</div>
       {signals.length>9&&<button className="mt-4 text-xs text-gold" onClick={()=>setTab("rules")}>View all rule results ({signals.length})</button>}
    </Card>
   </div>
   <Card className="mt-4 p-5"><CardTitle title="This week's focus" subtitle="Keep the founder's priorities visible and simple." action={<button className={buttonSecondary+" !h-8 !text-xs"} onClick={()=>setTab("planning")}>Manage goals</button>}/>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{state.goals.filter(g=>g.period==="weekly").map(g=><div className="rounded-xl border border-border/60 p-3" key={g.id}><div className="flex justify-between gap-2 text-xs"><span>{g.title}</span><span className="text-muted-foreground">{g.progress}%</span></div><div className="mt-3 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-gold" style={{width:g.progress+"%"}}/></div></div>)}</div>
   </Card>
   <div className="mt-4 flex flex-wrap gap-2"><button className={buttonSecondary} onClick={()=>setTab("reviews")}><BookOpen size={15}/> Weekly review</button><button className={buttonSecondary} onClick={()=>go("finance")}><ArrowUpRight size={15}/> Finance</button><button className={buttonSecondary} onClick={()=>go("products")}><ArrowUpRight size={15}/> Products</button></div>
  </>}
  {tab==="tasks"&&<>
   <div className="grid gap-4 lg:grid-cols-2">
    <Card className="p-5 sm:p-6"><CardTitle title="Founder tasks" subtitle="Same tasks used by product roadmaps and Studio workspaces." action={<button className={buttonSecondary+" !h-8 !text-xs"} onClick={()=>{setTaskDraft(freshTask());resetError()}}><Plus size={13}/> Add</button>}/>
     <div className="mt-4 max-h-[580px] space-y-2 overflow-auto">{sortedTasks.map(t=><div key={t.id} className="flex gap-2 rounded-xl border border-border/70 p-3">
       <button aria-label={"Mark task "+(t.status==="done"?"incomplete":"done")+": "+t.title} className={t.status==="done"?"text-positive":"text-muted-foreground"} onClick={()=>hq.upsert("tasks",{...t,status:t.status==="done"?"todo":"done"})}><Check size={17}/></button>
       <div className="min-w-0 flex-1"><p className={"text-xs font-medium "+(t.status==="done"?"text-muted-foreground line-through":"")}>{t.title}</p><p className="mt-1 text-[10px] text-muted-foreground">{fmtDate(t.dueDate)} · {t.priority} · {t.kind}</p></div>
       <select aria-label={"Task status "+t.title} className="max-w-[95px] rounded-lg border border-border bg-card p-1 text-[10px]" value={t.status} onChange={e=>hq.upsert("tasks",{...t,status:e.target.value as TaskStatus})}><option value="todo">To do</option><option value="in_progress">Working</option><option value="blocked">Blocked</option><option value="done">Done</option></select>
       <button aria-label={"Edit task "+t.title} className="text-muted-foreground hover:text-gold" onClick={()=>{setTaskDraft({...t});resetError()}}><Pencil size={14}/></button>
       <button aria-label={"Delete task "+t.title} className="text-muted-foreground hover:text-negative" onClick={()=>setConfirm({type:"tasks",id:t.id})}><Trash2 size={14}/></button>
      </div>)}{!sortedTasks.length&&<Empty title="No tasks" detail="Create a priority for this week."/>}</div>
    </Card>
    <Card className="p-5 sm:p-6"><CardTitle title="Reminders & follow-ups" subtitle="Mark done, edit due dates, snooze, or remove when no longer relevant." action={<button className={buttonSecondary+" !h-8 !text-xs"} onClick={()=>{setReminderDraft(freshReminder());resetError()}}><Plus size={13}/> Add</button>}/>
     <div className="mt-4 max-h-[580px] space-y-2 overflow-auto">{[...state.reminders].sort((a,b)=>a.completed===b.completed?a.dueDate.localeCompare(b.dueDate):a.completed?1:-1).map(r=><div key={r.id} className="flex items-start gap-2 rounded-xl border border-border/70 p-3">
       <input aria-label={"Complete "+r.title} type="checkbox" checked={r.completed} onChange={e=>hq.upsert("reminders",{...r,completed:e.target.checked})} className="mt-1 accent-[#D7B677]"/>
       <div className="min-w-0 flex-1"><p className={"text-xs font-semibold "+(r.completed?"line-through text-muted-foreground":"")}>{r.title}</p><p className="mt-1 text-[10px] text-muted-foreground">Due {fmtDate(r.dueDate)} · {r.priority}{r.snoozedUntil?" · Snoozed "+fmtDate(r.snoozedUntil):""}</p>{r.details&&<p className="mt-2 text-[11px] text-muted-foreground">{r.details}</p>}</div>
       <button aria-label={"Edit reminder "+r.title} className="text-muted-foreground hover:text-gold" onClick={()=>{setReminderDraft({...r});resetError()}}><Pencil size={14}/></button><button aria-label={"Delete reminder "+r.title} className="text-muted-foreground hover:text-negative" onClick={()=>setConfirm({type:"reminders",id:r.id})}><Trash2 size={14}/></button>
      </div>)}{!state.reminders.length&&<Empty title="No reminders" detail="Set a reminder, then return to HQ to see it when due."/>}</div>
    </Card>
   </div>
  </>}
  {tab==="planning"&&<>
   <div className="grid gap-4 lg:grid-cols-2">
    <Card className="p-5 sm:p-6"><CardTitle title="Weekly & monthly goals" subtitle="Keep a small set of measurable commitments." action={<button className={buttonSecondary+" !h-8 !text-xs"} onClick={()=>{setGoalDraft(freshGoal());resetError()}}><Plus size={13}/> Goal</button>}/>
      <div className="mt-4 space-y-2">{state.goals.map(g=><div key={g.id} className="rounded-xl border border-border/70 p-3">
        <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium">{g.title}</p><span className="text-[10px] text-muted-foreground">{g.period}</span></div>
        <div className="mt-3 flex items-center gap-3"><input aria-label={"Progress "+g.title} type="range" min="0" max="100" step="5" value={g.progress} onChange={e=>hq.upsert("goals",{...g,progress:Number(e.target.value)},{silent:true})} className="min-w-0 flex-1 accent-[#D7B677]"/><span className="text-xs font-semibold">{g.progress}%</span><button aria-label={"Edit goal "+g.title} onClick={()=>setGoalDraft({...g})}><Pencil size={14}/></button><button aria-label={"Delete goal "+g.title} onClick={()=>setConfirm({type:"goals",id:g.id})}><Trash2 size={14}/></button></div>
       </div>)}</div>
    </Card>
    <Card className="p-5 sm:p-6"><CardTitle title="Founder notes" subtitle="Pinned decisions, ideas and working thoughts stay in this browser." action={<button className={buttonSecondary+" !h-8 !text-xs"} onClick={()=>{setNoteDraft(freshNote());resetError()}}><Plus size={13}/> Note</button>}/>
      <div className="mt-4 space-y-2">{[...state.notes].sort((a,b)=>a.pinned===b.pinned?0:a.pinned?-1:1).map(n=><div className="rounded-xl border border-border/70 p-3" key={n.id}>
       <div className="flex items-start justify-between gap-2"><h3 className="text-xs font-semibold">{n.title}</h3><div className="flex gap-2"><button aria-label={(n.pinned?"Unpin ":"Pin ")+n.title} className={n.pinned?"text-gold":"text-muted-foreground"} onClick={()=>hq.upsert("notes",{...n,pinned:!n.pinned})}>{n.pinned?"Pinned":"Pin"}</button><button aria-label={"Edit note "+n.title} onClick={()=>setNoteDraft({...n})}><Pencil size={14}/></button><button aria-label={"Delete note "+n.title} onClick={()=>setConfirm({type:"notes",id:n.id})}><Trash2 size={14}/></button></div></div><p className="mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-muted-foreground">{n.body}</p>
      </div>)}</div>
    </Card>
   </div>
   <Card className="mt-4 p-5 sm:p-6"><CardTitle title="Quick links" subtitle="Safe HTTPS shortcuts. No credential-bearing URLs or secret query parameters." action={<button className={buttonSecondary+" !h-8 !text-xs"} onClick={()=>{setLinkDraft(freshLink());resetError()}}><Plus size={13}/> Link</button>}/>
    <div className="mt-4 flex flex-wrap gap-2">{state.links.map(l=><div className="flex items-center gap-2 rounded-xl border border-border/70 p-2" key={l.id}><a href={safeHttp(l.url)?l.url:undefined} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs hover:text-gold">{l.label}<ExternalLink size={12}/></a><button aria-label={"Edit link "+l.label} onClick={()=>setLinkDraft({...l})}><Pencil size={13}/></button><button aria-label={"Delete link "+l.label} onClick={()=>setConfirm({type:"links",id:l.id})}><Trash2 size={13}/></button></div>)}</div>
   </Card>
  </>}
  {tab==="reviews"&&<>
   <Card className="p-5 sm:p-6"><CardTitle title="Weekly operating review" subtitle="Capture what happened, the biggest risk and next week's focus. Figures freeze at save time."
    action={<button className={buttonSecondary+" !h-9 !text-xs"} onClick={()=>downloadCSV("ryzova-hq-weekly-reviews-demo.csv",state.operatingReviews.map(r=>({week:r.weekStart,wins:r.wins,challenges:r.challenges,next_focus:r.nextFocus,revenue_minor:r.revenueMinor,expenses_minor:r.expensesMinor,profit_minor:r.profitMinor,completed_tasks:r.completedTasks,open_tasks:r.openTasks,saved_at:r.createdAt,source:"fictional demo snapshot"})))}><Download size={14}/> Export reviews</button>}/>
    <form onSubmit={saveReview} className="mt-5 grid gap-3"><FormField label="Week starts Monday"><input type="date" className={inputClass+" max-w-[235px]"} aria-label="Review week start" required value={week} onChange={e=>{const selected=e.target.value;const date=dateValid(selected)?isoWeekStart(selected):selected;const old=state.operatingReviews.find(r=>r.weekStart===date);setWeek(date);setWins(old?.wins??"");setChallenges(old?.challenges??"");setNextFocus(old?.nextFocus??"");resetError()}}/></FormField>
     {existingReview&&<p className="text-xs text-gold">A review exists for this week. Saving will update its notes and refresh the frozen metrics.</p>}
     <FormField label="Wins & measurable progress"><textarea className={inputClass+" !h-auto py-2"} rows={3} maxLength={4000} value={wins} onChange={e=>setWins(e.target.value)} placeholder="What shipped, improved, or closed?"/></FormField>
     <FormField label="Challenges, blockers & lessons"><textarea className={inputClass+" !h-auto py-2"} rows={3} maxLength={4000} value={challenges} onChange={e=>setChallenges(e.target.value)} placeholder="What needs attention or a better decision?"/></FormField>
     <FormField label="Next week's top priorities"><textarea className={inputClass+" !h-auto py-2"} rows={3} maxLength={4000} value={nextFocus} onChange={e=>setNextFocus(e.target.value)} placeholder="What 1–3 outcomes matter most?"/></FormField>
     <div><button className={buttonPrimary} type="submit"><Save size={15}/> Save weekly review</button></div>
    </form>
   </Card>
   <div className="mt-4 space-y-3">{[...state.operatingReviews].sort((a,b)=>b.weekStart.localeCompare(a.weekStart)).map(r=><Card className="p-5" key={r.id}><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">Week of {fmtDate(r.weekStart)}</p><p className="mt-1 text-[10px] text-muted-foreground">Snapshot saved {fmtDate(r.createdAt.slice(0,10))} · {isCloudMode()?"Founder-entered management figures":"Fictional demo figures"}</p></div><div className="flex gap-2"><button className={buttonSecondary+" !h-8 !px-2 !text-xs"} onClick={()=>startReview(r)}><Pencil size={13}/> Edit</button><button aria-label={"Delete review "+r.weekStart} className={buttonSecondary+" !h-8 !px-2"} onClick={()=>setConfirm({type:"operatingReviews",id:r.id})}><Trash2 size={14}/></button></div></div>
    <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3"><span>Revenue: <strong>{displayMoney(state,r.revenueMinor,true)}</strong></span><span>Expenses: <strong>{displayMoney(state,r.expensesMinor,true)}</strong></span><span>Contribution: <strong>{displayMoney(state,r.profitMinor,true)}</strong></span></div>
    <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3"><div><p className="mb-1 font-semibold">Wins</p><p className="whitespace-pre-wrap text-muted-foreground">{r.wins||"—"}</p></div><div><p className="mb-1 font-semibold">Risks</p><p className="whitespace-pre-wrap text-muted-foreground">{r.challenges||"—"}</p></div><div><p className="mb-1 font-semibold">Next focus</p><p className="whitespace-pre-wrap text-muted-foreground">{r.nextFocus||"—"}</p></div></div>
   </Card>)}{!state.operatingReviews.length&&<Empty title="No weekly reviews recorded" detail="Write a short founder retrospective to preserve key decisions and priorities."/>}</div>
  </>}
  {tab==="rules"&&<>
   <Card className="p-5 sm:p-6"><CardTitle title="In-app automation rules" subtitle="Rule settings evaluated from existing demo records whenever this page is opened. No daemon or email delivery."/>
    <div className="mt-4 space-y-3">{state.automationRules.map(rule=><div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-4">
     <div><p className="text-sm font-semibold">{rule.title}</p><p className="mt-1 text-[11px] text-muted-foreground">{rule.kind.replaceAll("_"," ")} · {rule.kind==="task_due"||rule.kind==="milestone_due"?"Advance notice "+rule.leadDays+" days":rule.kind==="budget_warning"?"Threshold "+(rule.thresholdPct??85)+"%":"Immediate in-app check"}</p></div>
     <div className="flex items-center gap-3">
       {(rule.kind==="task_due"||rule.kind==="milestone_due")&&<label className="text-[10px] text-muted-foreground">Lead days <input aria-label={"Lead days "+rule.kind} type="number" min={0} max={60} className={inputClass+" ml-2 !h-8 !w-[75px]"} value={rule.leadDays} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<=60)hq.upsert("automationRules",{...rule,leadDays:n},{silent:true})}}/></label>}
       {rule.kind==="budget_warning"&&<label className="text-[10px] text-muted-foreground">Threshold (%) <input aria-label="Budget alert threshold" className={inputClass+" ml-2 !h-8 !w-[75px]"} type="number" min={1} max={100} value={rule.thresholdPct??85} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=1&&n<=100)hq.upsert("automationRules",{...rule,thresholdPct:n},{silent:true})}}/></label>}
       <label className="flex items-center gap-2 text-xs"><input aria-label={"Enable "+rule.kind} type="checkbox" checked={rule.enabled} onChange={e=>hq.upsert("automationRules",{...rule,enabled:e.target.checked})} className="accent-[#D7B677]"/> Enabled</label>
     </div>
    </div>)}</div>
   </Card>
   <Card className="mt-4 p-5"><CardTitle title="Current rule results" subtitle={signals.length+" rule matches; create reminders only when you decide."}/>
     <div className="mt-4 space-y-2">{signals.slice(0,40).map(x=><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 p-3 text-xs" key={x.key}>
       <span className="flex-1"><strong>{x.title}</strong><span className="ml-2 text-muted-foreground">{x.detail}</span></span><button disabled={state.reminders.some(r=>r.sourceKey===x.key)} onClick={()=>manualFollowUp(x.key)} className={buttonSecondary+" !h-8 !px-3 !text-[11px] disabled:opacity-40"}>{state.reminders.some(r=>r.sourceKey===x.key)?"Already tracked":"Create reminder"}</button>
      </div>)}{!signals.length&&<Empty title="No active triggers" detail="Enable a rule, adjust its threshold or add a task with an approaching deadline."/>}</div>
   </Card>
  </>}
  {tab==="connections"&&<>
   <Card className="p-5 sm:p-6"><CardTitle title="GitHub & Vercel — integration readiness" subtitle="Reference links and self-entered review notes; no OAuth, API keys, provider health checks, webhooks or real synchronization."/>
    <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-border/70 p-4"><p className="text-xs font-semibold">GitHub</p><p className="mt-2 text-sm text-gold">Not connected</p><p className="mt-2 text-[11px] text-muted-foreground">Private repository metrics, branches, issues and release status require an authenticated server-side GitHub App after owner access is verified.</p></div>
     <div className="rounded-xl border border-border/70 p-4"><p className="text-xs font-semibold">Vercel</p><p className="mt-2 text-sm text-gold">Not connected</p><p className="mt-2 text-[11px] text-muted-foreground">Live builds, deployment readiness, incidents and domains require protected server-side OAuth/API access. Browser demo cannot monitor deployments.</p></div></div>
    <p className="mt-4 text-xs text-muted-foreground">Never paste API secrets, OAuth tokens, deployment protection bypass tokens, passwords or real client information into this prototype.</p>
   </Card>
   <Card className="mt-4 p-5 sm:p-6"><CardTitle title="Manual source references" subtitle="Save public HTTPS repository/deployment URLs for quick access. Health is manual, never fetched."
    action={<button className={buttonPrimary+" !h-9"} onClick={()=>{setIntegrationDraft(freshIntegration());resetError()}}><Plus size={14}/> Add reference</button>}/>
    <div className="mt-4 grid gap-3 md:grid-cols-2">{state.integrationReferences.map(x=><div className="rounded-xl border border-border/70 p-4" key={x.id}>
     <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{x.label}</p><span className="text-[10px] uppercase text-muted-foreground">{x.provider}</span></div>
     <a target="_blank" rel="noreferrer" href={validExternalReference(x.provider,x.url)?x.url:undefined} className="mt-2 block truncate text-xs text-gold hover:underline">{x.url} <ExternalLink size={12} className="inline"/></a>
     <p className="mt-2 text-[11px] text-muted-foreground">Manual review: {x.manualHealth.replaceAll("_"," ")}{x.lastReviewedAt?" · "+fmtDate(x.lastReviewedAt.slice(0,10)):" · Never"}</p>
     {x.notes&&<p className="mt-2 whitespace-pre-wrap text-[11px] text-muted-foreground">{x.notes}</p>}
     <div className="mt-3 flex flex-wrap gap-2"><button className={buttonSecondary+" !h-8 !px-2 !text-xs"} onClick={()=>hq.upsert("integrationReferences",{...x,manualHealth:"reviewed_ok",lastReviewedAt:new Date().toISOString()})}>Mark reviewed</button>
      <button className={buttonSecondary+" !h-8 !px-2 !text-xs"} onClick={()=>hq.upsert("integrationReferences",{...x,manualHealth:"needs_attention",lastReviewedAt:new Date().toISOString()})}>Needs attention</button>
      <button aria-label={"Edit integration "+x.label} className="px-2 text-muted-foreground hover:text-gold" onClick={()=>{setIntegrationDraft({...x});resetError()}}><Pencil size={14}/></button>
      <button aria-label={"Delete integration "+x.label} className="px-2 text-muted-foreground hover:text-negative" onClick={()=>setConfirm({type:"integrationReferences",id:x.id})}><Trash2 size={14}/></button>
     </div>
    </div>)}{!state.integrationReferences.length&&<Empty title="No tracked references" detail="Add a GitHub repository or Vercel deployment link. Live integration is intentionally unavailable until the secure backend exists."/>}</div>
   </Card>
  </>}
  {confirm&&<div role="alertdialog" aria-modal="true" aria-label="Confirm demo record deletion" className="mt-5 rounded-xl border border-negative/20 bg-card p-5"><p className="text-xs">Delete this demo record? Other records are unaffected. This action cannot be undone.</p><div className="mt-3 flex gap-2"><button className={buttonSecondary} onClick={()=>setConfirm(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove(confirm.type,confirm.id);setConfirm(null)}}>Delete</button></div></div>}
  {taskDraft&&<Editor title={taskDraft.id?"Edit task":"New founder task"} close={()=>setTaskDraft(null)} submit={saveTask} error={error}>
    <FormField label="Task title"><input required maxLength={150} className={inputClass} value={taskDraft.title} onChange={e=>setTaskDraft({...taskDraft,title:e.target.value})}/></FormField>
    <FormField label="Due date"><input type="date" className={inputClass} value={taskDraft.dueDate??""} onChange={e=>setTaskDraft({...taskDraft,dueDate:e.target.value||undefined})}/></FormField>
    <FormField label="Status"><select className={inputClass} value={taskDraft.status} onChange={e=>setTaskDraft({...taskDraft,status:e.target.value as TaskStatus})}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="done">Done</option></select></FormField>
    <FormField label="Priority"><select className={inputClass} value={taskDraft.priority} onChange={e=>setTaskDraft({...taskDraft,priority:e.target.value as Priority})}>{(["urgent","high","medium","low"] as const).map(p=><option key={p}>{p}</option>)}</select></FormField>
    <FormField label="Type"><select className={inputClass} value={taskDraft.kind} onChange={e=>setTaskDraft({...taskDraft,kind:e.target.value as TaskKind})}>{(["task","bug","launch","maintenance"] as const).map(k=><option key={k}>{k}</option>)}</select></FormField>
    <FormField label="Product"><select className={inputClass} value={taskDraft.productId??""} onChange={e=>setTaskDraft({...taskDraft,productId:e.target.value||undefined,projectId:undefined})}><option value="">None</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
    <FormField label="Studio project"><select className={inputClass} value={taskDraft.projectId??""} onChange={e=>setTaskDraft({...taskDraft,projectId:e.target.value||undefined,productId:undefined})}><option value="">None</option>{state.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
    <FormField label="Notes"><textarea rows={2} className={inputClass+" !h-auto py-2"} value={taskDraft.description??""} onChange={e=>setTaskDraft({...taskDraft,description:e.target.value})}/></FormField>
  </Editor>}
  {reminderDraft&&<Editor title={reminderDraft.id?"Edit reminder":"New reminder"} close={()=>setReminderDraft(null)} submit={saveReminder} error={error}>
    <FormField label="Reminder title"><input maxLength={150} required className={inputClass} value={reminderDraft.title} onChange={e=>setReminderDraft({...reminderDraft,title:e.target.value})}/></FormField>
    <FormField label="Due date"><input type="date" required className={inputClass} value={reminderDraft.dueDate} onChange={e=>setReminderDraft({...reminderDraft,dueDate:e.target.value,snoozedUntil:undefined})}/></FormField>
    <FormField label="Priority"><select className={inputClass} value={reminderDraft.priority} onChange={e=>setReminderDraft({...reminderDraft,priority:e.target.value as Priority})}>{(["urgent","high","medium","low"] as const).map(p=><option key={p}>{p}</option>)}</select></FormField>
    <FormField label="Product"><select className={inputClass} value={reminderDraft.productId??""} onChange={e=>setReminderDraft({...reminderDraft,productId:e.target.value||undefined,projectId:undefined})}><option value="">None</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
    <FormField label="Studio project"><select className={inputClass} value={reminderDraft.projectId??""} onChange={e=>setReminderDraft({...reminderDraft,projectId:e.target.value||undefined,productId:undefined})}><option value="">None</option>{state.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
    <FormField label="Details"><textarea rows={2} className={inputClass+" !h-auto py-2"} value={reminderDraft.details??""} onChange={e=>setReminderDraft({...reminderDraft,details:e.target.value})}/></FormField>
  </Editor>}
  {goalDraft&&<Editor title={goalDraft.id?"Edit goal":"New goal"} close={()=>setGoalDraft(null)} submit={saveGoal} error={error}>
    <FormField label="Goal title"><input className={inputClass} value={goalDraft.title} maxLength={160} required onChange={e=>setGoalDraft({...goalDraft,title:e.target.value})}/></FormField>
    <FormField label="Period"><select className={inputClass} value={goalDraft.period} onChange={e=>setGoalDraft({...goalDraft,period:e.target.value as Goal["period"]})}><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></FormField>
    <FormField label="Progress (%)"><input type="number" min={0} max={100} className={inputClass} value={goalDraft.progress} onChange={e=>setGoalDraft({...goalDraft,progress:Number(e.target.value)})}/></FormField>
  </Editor>}
  {noteDraft&&<Editor title={noteDraft.id?"Edit note":"New note"} close={()=>setNoteDraft(null)} submit={saveNote} error={error}>
    <FormField label="Title"><input className={inputClass} maxLength={120} required value={noteDraft.title} onChange={e=>setNoteDraft({...noteDraft,title:e.target.value})}/></FormField>
    <FormField label="Content"><textarea className={inputClass+" !h-auto py-2"} maxLength={10000} rows={7} value={noteDraft.body} onChange={e=>setNoteDraft({...noteDraft,body:e.target.value})}/></FormField>
    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={noteDraft.pinned} onChange={e=>setNoteDraft({...noteDraft,pinned:e.target.checked})}/> Pin note</label>
  </Editor>}
  {linkDraft&&<Editor title={linkDraft.id?"Edit shortcut":"New shortcut"} close={()=>setLinkDraft(null)} submit={saveLink} error={error}>
    <FormField label="Label"><input className={inputClass} maxLength={90} required value={linkDraft.label} onChange={e=>setLinkDraft({...linkDraft,label:e.target.value})}/></FormField>
    <FormField label="HTTPS URL"><input type="url" className={inputClass} required value={linkDraft.url} onChange={e=>setLinkDraft({...linkDraft,url:e.target.value})}/></FormField>
  </Editor>}
  {integrationDraft&&<Editor title={integrationDraft.id?"Edit reference":"Add manual reference"} close={()=>setIntegrationDraft(null)} submit={saveIntegration} error={error}>
    <FormField label="Provider"><select className={inputClass} value={integrationDraft.provider} onChange={e=>setIntegrationDraft({...integrationDraft,provider:e.target.value as "github"|"vercel",url:"",manualHealth:"unknown",lastReviewedAt:undefined})}><option value="github">GitHub repository</option><option value="vercel">Vercel deployment/project</option></select></FormField>
    <FormField label="Label"><input className={inputClass} required maxLength={90} value={integrationDraft.label} onChange={e=>setIntegrationDraft({...integrationDraft,label:e.target.value})}/></FormField>
    <FormField label="Source URL"><input className={inputClass} type="url" required placeholder={integrationDraft.provider==="github"?"https://github.com/organisation/repository":"https://example.vercel.app"} value={integrationDraft.url} onChange={e=>setIntegrationDraft({...integrationDraft,url:e.target.value})}/></FormField>
    <FormField label="Linked product (optional)"><select className={inputClass} value={integrationDraft.productId??""} onChange={e=>setIntegrationDraft({...integrationDraft,productId:e.target.value||undefined})}><option value="">Not linked</option>{state.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></FormField>
    <FormField label="Manual review notes"><textarea rows={3} className={inputClass+" !h-auto py-2"} maxLength={500} value={integrationDraft.notes??""} onChange={e=>setIntegrationDraft({...integrationDraft,notes:e.target.value})}/></FormField>
    <p className="text-xs text-muted-foreground">No GitHub/Vercel API keys here. This stores only a manual URL and note in browser demo data; no provider is queried.</p>
  </Editor>}
 </div>;
}

function Editor({title,close,submit,error,children}:{title:string;close:()=>void;submit:(e:FormEvent)=>void;error:string;children:ReactNode}){
 return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#020B18]/85 p-4"><div role="dialog" aria-modal="true" aria-label={title} className="max-h-[92vh] w-full max-w-xl overflow-auto rounded-[24px] border border-border bg-card p-5 sm:p-7">
  <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2><button onClick={close} aria-label={"Close "+title}><X size={18}/></button></div>
  <form onSubmit={submit} className="space-y-3">{children}{error&&<p role="alert" className="text-xs text-negative">{error}</p>}<div className="flex justify-end gap-2"><button className={buttonSecondary} type="button" onClick={close}>Cancel</button><button className={buttonPrimary} type="submit"><Save size={14}/> Save</button></div></form>
 </div></div>;
}
