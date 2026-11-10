import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { dueReminders, founderDailyBrief, isoWeekStart, newOperatingReview, operationSignals, operationsCSVRows, validExternalReference, dateValid } from "./founder-ops";
import { pnl } from "./calc";
import { migrateBrowserDemoState } from "./store";
import type { HQState, HQReminder } from "./types";

const asOf="2026-10-31";
const seed=()=>createSeed(asOf);
describe("Phase 5 — safe founder operations",()=>{
 it("validates strict real dates and private references without credential-bearing URLs",()=>{
  expect(dateValid("2028-02-29")).toBe(true);
  expect(dateValid("2026-02-29")).toBe(false);
  expect(validExternalReference("github","https://github.com/RyzovaTech/ryzova-hq")).toBe(true);
  expect(validExternalReference("github","https://github.com/RyzovaTech")).toBe(false);
  expect(validExternalReference("github","https://github.com/org/repo?token=secret")).toBe(false);
  expect(validExternalReference("github","https://github.com.evil.io/org/repo")).toBe(false);
  expect(validExternalReference("github","http://github.com/org/repo")).toBe(false);
  expect(validExternalReference("vercel","https://ryzova-hq.vercel.app")).toBe(true);
  expect(validExternalReference("vercel","https://vercel.com/ryzova/projects/hq")).toBe(true);
  expect(validExternalReference("vercel","https://vercel.app.attacker.com")).toBe(false);
 });
 it("only emits task and milestone alerts for enabled rules and within lead windows",()=>{
  const s=seed();
  const alerts=operationSignals(s,asOf);
  expect(alerts.some(x=>x.kind==="task_due")).toBe(true);
  expect(alerts.some(x=>x.kind==="milestone_due")).toBe(true);
  const none={...s,automationRules:s.automationRules.map(r=>({...r,enabled:false}))};
  expect(operationSignals(none,asOf)).toEqual([]);
  const narrow={...s,automationRules:s.automationRules.map(r=>r.kind==="task_due"?{...r,leadDays:0}:r)};
  expect(operationSignals(narrow,asOf).filter(x=>x.kind==="task_due").length)
    .toBeLessThanOrEqual(alerts.filter(x=>x.kind==="task_due").length);
 });
 it("does not mark pending or cancelled invoices as overdue",()=>{
  const s=seed();
  const enabled=s.automationRules.filter(x=>x.kind==="invoice_overdue");
  const demo={...s,automationRules:enabled,
    transactions:s.transactions.filter(t=>t.type==="income"&&["pending","cancelled","overdue"].includes(t.status))};
  const ids=operationSignals(demo,asOf).map(x=>x.targetId);
  expect(ids.every(id=>demo.transactions.find(t=>t.id===id)?.status==="overdue")).toBe(true);
  expect(ids.length).toBe(demo.transactions.filter(t=>t.status==="overdue").length);
 });
 it("filters completed and snoozed reminders, sorting by priority",()=>{
  const s=seed();
  const row=(id:string,priority:HQReminder["priority"],completed=false,snoozedUntil?:string):HQReminder=>({
   id,title:id,dueDate:"2026-10-20",priority,completed,snoozedUntil,createdAt:"2026-10-01T12:00:00Z",
  });
  const demo={...s,reminders:[row("low","low"),row("urgent","urgent"),row("done","urgent",true),row("later","high",false,"2026-11-02")]};
  expect(dueReminders(demo,asOf).map(x=>x.id)).toEqual(["urgent","low"]);
 });
 it("weekly review freezes source-week finance snapshot and respects Monday bounds",()=>{
  const s=seed();
  const monday=isoWeekStart(asOf);
  expect(monday).toBe("2026-10-26");
  const record=newOperatingReview(s,monday,{wins:"Shipped demo",challenges:"No auth",nextFocus:"Review Phase 1"},"test-review","2026-10-31T12:00:00Z");
  const source=pnl(s.transactions.filter(t=>t.date>=monday&&t.date<="2026-10-31"));
  expect(record.revenueMinor).toBe(source.revenue);
  expect(record.expensesMinor).toBe(source.expenses);
  expect(record.profitMinor).toBe(source.profit);
  expect(record.weekStart).toBe(monday);
  expect(()=>newOperatingReview(s,"2026-10-27",{wins:"",challenges:"",nextFocus:""},"id","now")).toThrow();
 });
 it("skips weekly review signal once the review exists for the same ISO week",()=>{
  const s=seed(), monday=isoWeekStart(asOf);
  expect(operationSignals(s,asOf).some(x=>x.kind==="weekly_review")).toBe(true);
  const completed={...s,operatingReviews:[newOperatingReview(s,monday,{wins:"X",challenges:"Y",nextFocus:"Z"},"r1","now")]};
  expect(operationSignals(completed,asOf).some(x=>x.kind==="weekly_review")).toBe(false);
 });
 it("brief includes due items but never changes the underlying state",()=>{
  const s=seed(), json=JSON.stringify(s);
  const result=founderDailyBrief(s,asOf);
  expect(result.openTasks).toBe(s.tasks.filter(t=>t.status!=="done").length);
  expect(result.reminders).toEqual(dueReminders(s,asOf));
  expect(JSON.stringify(s)).toBe(json);
 });
 it("migrates previous browser-only demo state without altering records or inventing live connections",()=>{
  const old=seed();
  const financeIds=old.transactions.map(t=>t.id);
  const taskIds=old.tasks.map(t=>t.id);
  const projectIds=old.projects.map(p=>p.id);
  const previous={...old,reminders:undefined,automationRules:undefined,operatingReviews:undefined,integrationReferences:undefined,
    clients:undefined,projects:old.projects.map(p=>({...p,clientId:undefined}))} as unknown as HQState;
  const migrated=migrateBrowserDemoState(previous);
  expect(migrated.transactions.map(t=>t.id)).toEqual(financeIds);
  expect(migrated.tasks.map(t=>t.id)).toEqual(taskIds);
  expect(migrated.projects.map(p=>p.id)).toEqual(projectIds);
  expect(migrated.clients.length).toBeGreaterThan(0);
  expect(migrated.projects.every(p=>p.clientId)).toBe(true);
  expect(migrated.reminders).toEqual([]);
  expect(migrated.automationRules.length).toBeGreaterThan(0);
  expect(migrated.integrationReferences).toEqual([]);
  expect(migrated.operatingReviews).toEqual([]);
 });
 it("exports local task and reminder rows with demo provenance",()=>{
  const s=seed(), rows=operationsCSVRows(s);
  expect(rows.length).toBe(s.tasks.length+s.reminders.length);
  expect(rows.every(x=>x.source==="fictional demo")).toBe(true);
 });
});
