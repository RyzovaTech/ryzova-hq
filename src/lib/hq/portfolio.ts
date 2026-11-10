/** Shared Phase 3 portfolio selectors. No duplicate transactions or phantom revenue. */
import type { HQState, Product, ProjectStatus, StudioClient, StudioProject } from "./types";
import { filterRange, pnl, productFinancials, projectFinancials } from "./calc";

export const validDate = (input:string) => {
  const d = new Date(input + "T12:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(input) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10)===input;
};
export const validWebsite = (input:string) => {
  if (!input.trim()) return true;
  try {
    const url = new URL(input);
    return url.protocol==="https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
};
export function linkedProjectClient(state:HQState,project:StudioProject):StudioClient|undefined {
  return state.clients.find(c=>c.id===project.clientId)
    ?? state.clients.find(c=>c.name.trim().toLowerCase()===project.client.trim().toLowerCase());
}
export function projectsForClient(state:HQState,client:StudioClient):StudioProject[] {
  return state.projects.filter(p=>p.clientId===client.id || (!p.clientId && p.client.trim().toLowerCase()===client.name.trim().toLowerCase()));
}
export function canDeleteClient(state:HQState,id:string):boolean {
  const client=state.clients.find(c=>c.id===id);
  return !!client && projectsForClient(state,client).length===0;
}
/** Only delete genuinely unused discovery records. Preserve contracted history. */
export function canDeleteProject(state:HQState,id:string):boolean {
  const project=state.projects.find(p=>p.id===id);
  if(!project || !["lead","discussion","proposal"].includes(project.status)) return false;
  return !state.transactions.some(t=>t.projectId===id)
    && !state.recurring.some(r=>r.projectId===id)
    && !state.milestones.some(m=>m.projectId===id)
    && !state.tasks.some(t=>t.projectId===id);
}
export function canDeleteProductCategory(state:HQState,id:string):boolean {
  return !!state.productCategories.find(c=>c.id===id) && !state.products.some(p=>p.categoryId===id);
}
export function productPerformance(state:HQState, productId:string) {
  const p=state.products.find(x=>x.id===productId);
  const finances=productFinancials(state,productId,state.ui.dateRange);
  const milestones=state.milestones.filter(m=>m.productId===productId);
  const tasks=state.tasks.filter(t=>t.productId===productId);
  const history=state.transactions.filter(t=>t.productId===productId);
  return {product:p,finances,milestones,tasks,history,
    pendingTasks:tasks.filter(t=>t.status!=="done").length,
    overdueMilestones:milestones.filter(m=>m.status!=="done" && m.date < new Date().toISOString().slice(0,10)).length};
}
export function projectPerformance(state:HQState, projectId:string) {
  const p=state.projects.find(x=>x.id===projectId);
  const finances=projectFinancials(state,projectId);
  const inPeriod=pnl(filterRange(state.transactions,state.ui.dateRange).filter(t=>t.projectId===projectId));
  const milestones=state.milestones.filter(m=>m.projectId===projectId);
  const tasks=state.tasks.filter(t=>t.projectId===projectId);
  return {project:p,finances,inPeriod,milestones,tasks,
    pendingTasks:tasks.filter(t=>t.status!=="done").length};
}
export function clientPerformance(state:HQState,clientId:string) {
  const client=state.clients.find(c=>c.id===clientId);
  const projects=client?projectsForClient(state,client):[];
  const ids=new Set(projects.map(p=>p.id));
  const txs=state.transactions.filter(t=>t.projectId && ids.has(t.projectId));
  const totals=pnl(txs);
  const pipeline=projects.filter(p=>["lead","discussion","proposal"].includes(p.status)).length;
  return {client,projects,...totals,pipeline};
}
export const projectStages:ProjectStatus[]=["lead","discussion","proposal","approved","in_development","review","delivered","maintenance","completed","cancelled"];
export const statusGroups:Record<string,ProjectStatus[]>={
  Leads:["lead","discussion","proposal"],
  Delivery:["approved","in_development","review"],
  Completed:["delivered","maintenance","completed"],
  Inactive:["cancelled"],
};
/** Summarises linked financial records once per transaction, never by duplicating project totals. */
export function studioSummary(state:HQState) {
  const rows=state.transactions.filter(t=>t.businessUnitId==="bu-studio");
  const all=pnl(rows);
  const period=pnl(filterRange(rows,state.ui.dateRange));
  const pipeline=state.projects.filter(p=>["lead","discussion","proposal"].includes(p.status)).length;
  const active=state.projects.filter(p=>["approved","in_development","review","maintenance"].includes(p.status)).length;
  const outstanding=state.transactions.filter(t=>t.businessUnitId==="bu-studio" && t.type==="income" && (t.status==="pending" || t.status==="overdue"))
    .reduce((total,t)=>total+t.reportingAmountMinor,0);
  return {all,period,pipeline,active,outstanding};
}
