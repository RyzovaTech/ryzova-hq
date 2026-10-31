import { useState, type FormEvent } from "react";
import { ArrowUpRight, CheckCircle2, Download, FolderKanban, Plus, RefreshCcw, TrendingUp, Users, Wrench } from "lucide-react";
import type { HQState, Task, TaskStatus } from "@/lib/hq/types";
import { activeUsers, budgetUsage, byBusinessUnit, latestMetric, latestValuation, mrr, pnl, projectFinancials, scenarioEstimate, userSeries } from "@/lib/hq/calc";
import { fmtDate, todayISO } from "@/lib/hq/dates";
import { formatNumber } from "@/lib/hq/money";
import { hq, newId } from "@/lib/hq/store";
import { downloadCSV, transactionsToRows } from "@/lib/hq/csv";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, PageTitle, Status, buttonPrimary, buttonSecondary } from "./shared";
import { AreaChart, Area, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Studio } from "./studio";
import { AnalyticsIntelligence, FounderDecisionReport } from "./insights-dashboard";
import { GrowthIntelligence } from "./growth-intelligence";
import { ValuationStudio } from "./valuation-studio";

export type OtherPage = "studio"|"analytics"|"growth"|"valuations"|"operations"|"reports"|"activity"|"settings";
export function OtherSection({page,state,go}:{page:OtherPage;state:HQState;go:(page:string)=>void}) {
 switch(page){
  case "studio": return <Studio state={state}/>;
  case "analytics": return <AnalyticsIntelligence state={state}/>;
  case "growth": return <GrowthIntelligence state={state} go={go}/>;
  case "valuations": return <ValuationStudio state={state}/>;
  case "operations": return <OperationsSection state={state}/>;
  case "reports": return <ReportsSection state={state}/>;
  case "activity": return <ActivitySection state={state}/>;
  case "settings": return <SettingsSection state={state}/>;
 }
}
function OperationsSection({state}:{state:HQState}) {
 const [show,setShow]=useState(false);const [title,setTitle]=useState("");const [due,setDue]=useState(todayISO());
 const makeTask=(e:FormEvent)=>{e.preventDefault();if(!title.trim())return;const task:Task={id:newId("task"),title:title.trim(),status:"todo",kind:"task",priority:"medium",dueDate:due,createdAt:new Date().toISOString()};hq.upsert("tasks",task);setTitle("");setShow(false)};
 return <div><PageTitle eyebrow="Execution / Operations" title="Make the important work visible" subtitle="Tasks, deadlines and product delivery priorities for a solo-founder workflow." action={<button onClick={()=>setShow(x=>!x)} className={buttonPrimary}><Plus size={15}/> Add task</button>}/>
 {show&&<form onSubmit={makeTask} className="mb-5 grid gap-3 rounded-2xl border border-gold/20 bg-card p-5 sm:grid-cols-[1fr_160px_auto]"><input className={inputClass} required placeholder="What needs doing?" value={title} onChange={e=>setTitle(e.target.value)}/><input aria-label="Due date" className={inputClass} type="date" value={due} onChange={e=>setDue(e.target.value)}/><button className={buttonPrimary}>Save task</button></form>}
 <div className="grid gap-4 lg:grid-cols-2">{(["todo","in_progress","blocked","done"] as TaskStatus[]).map(status=>{const tasks=state.tasks.filter(t=>t.status===status);return <Card key={status} className="p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold capitalize">{status.replaceAll("_"," ")}</h2><Status value={status} label={String(tasks.length)}/></div><div className="mt-4 space-y-2">{tasks.slice(0,12).map(t=><div key={t.id} className="rounded-xl border border-border/70 bg-background/35 p-3.5"><p className="text-xs font-medium">{t.title}</p><div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-muted-foreground"><span>{fmtDate(t.dueDate)} · {t.priority}</span><select aria-label={`Status for ${t.title}`} className="max-w-[135px] rounded-md border border-border bg-card p-1 text-[10px]" value={t.status} onChange={e=>hq.upsert("tasks",{...t,status:e.target.value as TaskStatus})}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="done">Done</option></select></div></div>)}{!tasks.length&&<p className="py-5 text-center text-xs text-muted-foreground">Nothing here right now.</p>}</div></Card>})}</div>
 <Card className="mt-4 p-5"><CardTitle title="Upcoming milestones" subtitle="Across products and client projects"/><div className="mt-4 grid gap-3 md:grid-cols-2">{state.milestones.slice(0,8).map(m=><div key={m.id} className="flex justify-between gap-3 rounded-xl border border-border px-4 py-3 text-xs"><span>{m.title}</span><span className="whitespace-nowrap text-muted-foreground">{fmtDate(m.date)}</span></div>)}</div></Card></div>;
}
function ReportsSection({state}:{state:HQState}) {
 return <div><PageTitle eyebrow="Records / Reports" title="Company reports" subtitle="Readable founder summaries and exports. Records are fictional and not audited." action={<button onClick={()=>downloadCSV("ryzova-hq-demo-ledger.csv",transactionsToRows(state,state.transactions))} className={buttonPrimary}><Download size={15}/> Export all transactions</button>}/>
 <FounderDecisionReport state={state}/></div>;
}
function ActivitySection({state}:{state:HQState}) {
 return <div><PageTitle eyebrow="History / Activity" title="Every action has context" subtitle="The demo store records local edits. The future production system needs a real server-side, tamper-resistant audit log."/>
 <Card className="p-6"><CardTitle title="Recent changes" subtitle="Local activity records"/><div className="mt-5 divide-y divide-border/60">{state.activity.slice(0,45).map(a=><div key={a.id} className="flex gap-3 py-4"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-gold"/><div className="min-w-0"><p className="text-xs font-medium">{a.summary}</p><p className="mt-1 text-[11px] text-muted-foreground">{fmtDate(a.at.slice(0,10))} · {a.action} · {a.actor}</p></div></div>)}{!state.activity.length&&<Empty title="No activity" detail="Add a record to see a local activity event."/>}</div></Card></div>;
}
function SettingsSection({state}:{state:HQState}) {
 const current=[...state.rates].filter(x=>x.base==="USD"&&x.quote==="LKR").sort((a,b)=>b.rateDate.localeCompare(a.rateDate))[0];
 const [rate,setRate]=useState(String(current?.rate??299.5));const [confirm,setConfirm]=useState(false);
 function saveRate(e:FormEvent){e.preventDefault();const v=Number(rate);if(!Number.isFinite(v)||v<=0||v>100000)return;hq.upsert("rates",{id:newId("fx"),base:"USD",quote:"LKR",rate:v,source:"manual",rateDate:todayISO(),note:"Manual sample rate for future demo entries"});}
 return <div><PageTitle eyebrow="Workspace / Settings" title="Make HQ yours" subtitle="Demo-only preferences, widget visibility and currency samples. No real login or secure financial storage is connected."/>
 <div className="grid gap-4 lg:grid-cols-2"><Card className="p-6"><CardTitle title="Appearance" subtitle="Choose your preferred working environment"/><div className="mt-5 flex gap-2">{(["dark","light"] as const).map(t=><button key={t} className={(state.ui.theme===t?buttonPrimary:buttonSecondary)+" flex-1 capitalize"} onClick={()=>hq.setUI({theme:t})}>{t} mode</button>)}</div></Card>
 <Card className="p-6"><CardTitle title="Manual sample exchange rate" subtitle="USD to LKR — not a live market quote"/><form className="mt-5 flex gap-2" onSubmit={saveRate}><input type="number" min="0.01" step="any" className={inputClass} value={rate} onChange={e=>setRate(e.target.value)}/><button className={buttonPrimary}>Save rate</button></form><p className="mt-3 text-xs text-muted-foreground">Saved transactions retain their historical conversion amount.</p></Card>
 <Card className="p-6"><CardTitle title="Dashboard widgets" subtitle="Hide or show sections on the overview"/><div className="mt-4 space-y-3">{state.ui.widgets.map(w=><label key={w.id} className="flex items-center justify-between gap-3 text-xs"><span>{w.title}</span><input type="checkbox" checked={w.visible} onChange={e=>hq.setUI({widgets:state.ui.widgets.map(x=>x.id===w.id?{...x,visible:e.target.checked}:x)})} className="h-4 w-4 accent-[#D7B677]"/></label>)}</div></Card>
 <Card className="p-6"><CardTitle title="Demo workspace" subtitle="Browser-only persistence, no secure backend"/><p className="mt-4 text-xs leading-relaxed text-muted-foreground">Use this control to restore the original fictional demo records. Do not enter actual company finances until real authentication, permissions and secure storage are implemented.</p><button className={buttonSecondary+" mt-5"} onClick={()=>setConfirm(true)}><RefreshCcw size={15}/> Reset demo workspace</button></Card></div>
 {confirm&&<div className="fixed inset-0 z-[90] grid place-items-center bg-[#020B18]/80 p-4"><div role="alertdialog" aria-modal="true" aria-labelledby="reset-title" className="max-w-sm rounded-xl border border-border bg-card p-6"><h2 id="reset-title" className="font-semibold">Reset all demo records?</h2><p className="mt-2 text-sm text-muted-foreground">All your browser-only edits will be replaced with the original fictional dataset.</p><div className="mt-5 flex justify-end gap-2"><button className={buttonSecondary} onClick={()=>setConfirm(false)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.resetDemo();setConfirm(false)}}>Reset demo</button></div></div></div>}</div>;
}
