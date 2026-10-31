/**
 * Phase 5 — founder workflows, entirely local and deterministic.
 * No background scheduler, network access, email/push send or live provider sync.
 */
import { addDays, format, startOfWeek } from "date-fns";
import { budgetUsage, pnl } from "./calc";
import { todayISO, parse, toISO } from "./dates";
import type { HQAutomationKind, HQAutomationRule, HQIntegrationReference, HQOperatingReview, HQReminder, HQState, ISODate, Priority } from "./types";

export const isoWeekStart = (day:ISODate):ISODate => toISO(startOfWeek(parse(day),{weekStartsOn:1}));
export const dateValid=(s:string)=> {
  const d=new Date(s+"T12:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;
};
export const validExternalReference=(provider:"github"|"vercel", value:string):boolean=>{
  try {
    const u=new URL(value);
    if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.port)return false;
    const host=u.hostname.toLowerCase();
    if(provider==="github")return host==="github.com"&&u.pathname.split("/").filter(Boolean).length>=2;
    return host==="vercel.com"||host.endsWith(".vercel.app");
  }catch{return false;}
};

export type OperationSignal={
 key:string;kind:HQAutomationKind;title:string;detail:string;dueDate?:ISODate;
 severity:"urgent"|"watch"|"info"; targetId?:string;
};
const ruleOf=(state:HQState,kind:HQAutomationKind):HQAutomationRule|undefined=>state.automationRules.find(r=>r.kind===kind&&r.enabled);
const byUrgency=(a:OperationSignal,b:OperationSignal)=>{
 const rank={urgent:0,watch:1,info:2};
 return rank[a.severity]-rank[b.severity]||(a.dueDate??"9999").localeCompare(b.dueDate??"9999")||a.key.localeCompare(b.key);
};
/** Signals exist only while HQ runs in an open tab. Their state is NOT delivery history. */
export function operationSignals(state:HQState, today:ISODate=todayISO()):OperationSignal[]{
 const out:OperationSignal[]=[];
 const tasks=ruleOf(state,"task_due");
 if(tasks){
  const max=toISO(addDays(parse(today),Math.max(0,Math.min(60,tasks.leadDays))));
  for(const t of state.tasks){
   if(t.status==="done"||!t.dueDate||t.dueDate>max)continue;
   out.push({key:"task:"+t.id,kind:"task_due",title:t.title,detail:t.status==="blocked"?"Blocked task needs attention":t.dueDate<today?"Task is overdue":"Task is due soon",
    dueDate:t.dueDate,targetId:t.id,severity:t.dueDate<today||t.status==="blocked"?"urgent":"watch"});
  }
 }
 const milestones=ruleOf(state,"milestone_due");
 if(milestones){
  const max=toISO(addDays(parse(today),Math.max(0,Math.min(60,milestones.leadDays))));
  for(const m of state.milestones){
   if(m.status==="done"||(m.date>max&&m.status!=="at_risk"))continue;
   out.push({key:"milestone:"+m.id,kind:"milestone_due",title:m.title,detail:m.status==="at_risk"?"Milestone flagged at risk":m.date<today?"Milestone past due":"Milestone coming up",
     dueDate:m.date,targetId:m.id,severity:m.status==="at_risk"||m.date<today?"urgent":"watch"});
  }
 }
 if(ruleOf(state,"invoice_overdue")){
  for(const t of state.transactions){
   if(t.type!=="income"||t.status!=="overdue")continue;
   out.push({key:"invoice:"+t.id,kind:"invoice_overdue",title:t.description,detail:"Recorded overdue income. Confirm against the actual invoice; this is fictional demo data.",
     dueDate:t.date,targetId:t.id,severity:"urgent"});
  }
 }
 const budgets=ruleOf(state,"budget_warning");
 if(budgets){
  const threshold=Math.max(1,Math.min(100,budgets.thresholdPct??85));
  for(const b of budgetUsage(state,today.slice(0,7))){
   if(b.monthlyLimitMinor<=0||b.pct<threshold)continue;
   out.push({key:"budget:"+b.id+":"+today.slice(0,7),kind:"budget_warning",title:b.name+" budget",
     detail:Math.round(b.pct)+"% of monthly recorded budget used; may include unpaid expenses.",
     targetId:b.id,severity:b.pct>=100?"urgent":"watch"});
  }
 }
 if(ruleOf(state,"weekly_review")){
  const start=isoWeekStart(today);
  if(!state.operatingReviews.some(r=>r.weekStart===start))out.push({
   key:"review:"+start,kind:"weekly_review",title:"Weekly founder review",
   detail:"No review saved for the current week. Prepare wins, risks and next priorities.",
   dueDate:today,severity:"info",
  });
 }
 return out.sort(byUrgency);
}
export function dueReminders(state:HQState,today:ISODate=todayISO()):HQReminder[]{
 return state.reminders.filter(r=>!r.completed&&(r.snoozedUntil??r.dueDate)<=today)
   .sort((a,b)=>{
     const rank:Record<Priority,number>={urgent:0,high:1,medium:2,low:3};
     return rank[a.priority]-rank[b.priority]||(a.snoozedUntil??a.dueDate).localeCompare(b.snoozedUntil??b.dueDate);
   });
}
export function founderDailyBrief(state:HQState,today:ISODate=todayISO()){
 const open=state.tasks.filter(t=>t.status!=="done");
 const dueSoon=open.filter(t=>t.dueDate&&t.dueDate>=today&&t.dueDate<=toISO(addDays(parse(today),7)));
 const late=open.filter(t=>t.dueDate&&t.dueDate<today);
 const blocked=open.filter(t=>t.status==="blocked");
 const pending=state.transactions.filter(t=>t.type==="income"&&t.status==="overdue");
 const milestones=state.milestones.filter(m=>m.status!=="done"&&m.date>=today&&m.date<=toISO(addDays(parse(today),14)));
 return {today,openTasks:open.length,doneTasks:state.tasks.filter(t=>t.status==="done").length,blockedTasks:blocked.length,overdueTasks:late.length,
  dueThisWeek:dueSoon.length,overdueInvoices:pending.length,upcomingMilestones:milestones.length,
  reminders:dueReminders(state,today),signals:operationSignals(state,today)};
}
export function newOperatingReview(state:HQState,weekStart:ISODate,notes:{wins:string;challenges:string;nextFocus:string},id:string,createdAt:string):HQOperatingReview{
 if(!dateValid(weekStart)||weekStart!==isoWeekStart(weekStart))throw new Error("Review must begin on a valid Monday");
 const end=toISO(addDays(parse(weekStart),6));
 // A retrospective saved today cannot include future-dated entries within this week.
 const capturedOn=dateValid(createdAt.slice(0,10))?createdAt.slice(0,10):todayISO();
 const cutoff=end<capturedOn?end:capturedOn;
 const txs=state.transactions.filter(t=>t.date>=weekStart&&t.date<=cutoff);
 const numbers=pnl(txs);
 const tasks=state.tasks.filter(t=>t.dueDate&&t.dueDate>=weekStart&&t.dueDate<=end);
 return {id,weekStart,createdAt,wins:notes.wins.trim(),challenges:notes.challenges.trim(),nextFocus:notes.nextFocus.trim(),
  revenueMinor:numbers.revenue,expensesMinor:numbers.expenses,profitMinor:numbers.profit,
  completedTasks:tasks.filter(t=>t.status==="done").length,openTasks:tasks.filter(t=>t.status!=="done").length};
}
export function operationsCSVRows(state:HQState){
 return state.tasks.map(t=>({record:"task",title:t.title,date:t.dueDate??"",status:t.status,priority:t.priority,linked_product:t.productId??"",linked_project:t.projectId??"",source:"fictional demo"}))
 .concat(state.reminders.map(r=>({record:"reminder",title:r.title,date:r.dueDate,status:r.completed?"done":"open",priority:r.priority,linked_product:r.productId??"",linked_project:r.projectId??"",source:"fictional demo"})));
}
