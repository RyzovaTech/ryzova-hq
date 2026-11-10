import { useState, type FormEvent } from "react";
import { ArrowUpRight, CheckCircle2, Download, FolderKanban, Plus, RefreshCcw, TrendingUp, Users, Wrench } from "lucide-react";
import type { HQState, Task, TaskStatus } from "@/lib/hq/types";
import { activeUsers, budgetUsage, byBusinessUnit, latestMetric, latestValuation, mrr, pnl, projectFinancials, scenarioEstimate, userSeries } from "@/lib/hq/calc";
import { fmtDate, todayISO } from "@/lib/hq/dates";
import { formatNumber } from "@/lib/hq/money";
import { hq, isCloudMode, newId } from "@/lib/hq/store";
import { downloadCSV, transactionsToRows } from "@/lib/hq/csv";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, PageTitle, Status, buttonPrimary, buttonSecondary } from "./shared";
import { AreaChart, Area, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Studio } from "./studio";
import { FounderWorkspace } from "./founder-workspace";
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
  case "operations": return <FounderWorkspace state={state} go={go}/>;
  case "reports": return <ReportsSection state={state}/>;
  case "activity": return <ActivitySection state={state}/>;
  case "settings": return <SettingsSection state={state}/>;
 }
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
 function saveRate(e:FormEvent){e.preventDefault();const v=Number(rate);if(!Number.isFinite(v)||v<=0||v>100000)return;hq.upsert("rates",{id:newId("fx"),base:"USD",quote:"LKR",rate:v,source:"manual",rateDate:todayISO(),note:"Manual rate for future entries — never a provider quote"});}
 return <div><PageTitle eyebrow="Workspace / Settings" title="Make HQ yours" subtitle={isCloudMode()?"Private owner workspace preferences, manual FX rates, and secure synchronization.":"Demo-only preferences and widget visibility; no secure storage connected."}/>
 <div className="grid gap-4 lg:grid-cols-2"><Card className="p-6"><CardTitle title="Appearance" subtitle="Choose your preferred working environment"/><div className="mt-5 flex gap-2">{(["dark","light"] as const).map(t=><button key={t} className={(state.ui.theme===t?buttonPrimary:buttonSecondary)+" flex-1 capitalize"} onClick={()=>hq.setUI({theme:t})}>{t} mode</button>)}</div></Card>
 <Card className="p-6"><CardTitle title="Manual sample exchange rate" subtitle="USD to LKR — manual entry; not a live market quote"/><form className="mt-5 flex gap-2" onSubmit={saveRate}><input type="number" min="0.01" step="any" className={inputClass} value={rate} onChange={e=>setRate(e.target.value)}/><button className={buttonPrimary}>Save rate</button></form><p className="mt-3 text-xs text-muted-foreground">Saved transactions retain their historical conversion amount.</p></Card>
 <Card className="p-6"><CardTitle title="Dashboard widgets" subtitle="Hide or show sections on the overview"/><div className="mt-4 space-y-3">{state.ui.widgets.map(w=><label key={w.id} className="flex items-center justify-between gap-3 text-xs"><span>{w.title}</span><input type="checkbox" checked={w.visible} onChange={e=>hq.setUI({widgets:state.ui.widgets.map(x=>x.id===w.id?{...x,visible:e.target.checked}:x)})} className="h-4 w-4 accent-[#D7B677]"/></label>)}</div></Card>
 {!isCloudMode()&&<Card className="p-6"><CardTitle title="Demo workspace" subtitle="Browser-only persistence, no secure backend"/><p className="mt-4 text-xs leading-relaxed text-muted-foreground">Use this control to restore the original fictional demo records. Do not enter actual company finances until real authentication, permissions and secure storage are implemented.</p><button className={buttonSecondary+" mt-5"} onClick={()=>setConfirm(true)}><RefreshCcw size={15}/> Reset demo workspace</button></Card>}</div>
 {confirm&&!isCloudMode()&&<div className="fixed inset-0 z-[90] grid place-items-center bg-[#020B18]/80 p-4"><div role="alertdialog" aria-modal="true" aria-labelledby="reset-title" className="max-w-sm rounded-xl border border-border bg-card p-6"><h2 id="reset-title" className="font-semibold">Reset all demo records?</h2><p className="mt-2 text-sm text-muted-foreground">All your browser-only edits will be replaced with the original fictional dataset.</p><div className="mt-5 flex justify-end gap-2"><button className={buttonSecondary} onClick={()=>setConfirm(false)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.resetDemo();setConfirm(false)}}>Reset demo</button></div></div></div>}</div>;
}
