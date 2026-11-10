import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { pnl, productFinancials, projectFinancials } from "./calc";
import { canDeleteClient, canDeleteProject, canDeleteProductCategory, clientPerformance, linkedProjectClient, productPerformance, projectPerformance, projectsForClient, studioSummary, validDate, validWebsite } from "./portfolio";
import type { HQState, StudioClient, Transaction } from "./types";

const seed=()=>createSeed("2026-10-31");
describe("Phase 3 portfolio",()=>{
 it("seeds linked fictional Studio clients without losing existing project labels",()=>{
  const state=seed();
  expect(state.clients.length).toBeGreaterThanOrEqual(7);
  for(const p of state.projects){
   const client=linkedProjectClient(state,p);
   expect(client?.name).toBe(p.client);
   expect(projectsForClient(state,client!)).toContainEqual(p);
  }
 });
 it("cannot delete a client with projects or a product category referenced by products",()=>{
  const state=seed();
  expect(canDeleteClient(state,state.clients[0]!.id)).toBe(false);
  expect(canDeleteProductCategory(state,state.products[0]!.categoryId)).toBe(false);
  const newClient:StudioClient={id:"c-free",name:"Free demo client",notes:"",createdAt:"2026-10-31T09:00:00Z"};
  const augmented:HQState={...state,clients:[...state.clients,newClient],productCategories:[...state.productCategories,{id:"pc-free",name:"New demo category"}]};
  expect(canDeleteClient(augmented,newClient.id)).toBe(true);
  expect(canDeleteProductCategory(augmented,"pc-free")).toBe(true);
 });
 it("preserves linked financial totals on product archive; no duplicate source transactions",()=>{
  const state=seed();const p=state.products.find(x=>x.id==="p-epen")!;
  const before=productFinancials(state,p.id,state.ui.dateRange);
  const archived:HQState={...state,products:state.products.map(x=>x.id===p.id?{...x,status:"archived"}:x)};
  const after=productFinancials(archived,p.id,state.ui.dateRange);
  expect(after.revenue).toBe(before.revenue);
  expect(after.expenses).toBe(before.expenses);
  expect(after.profit).toBe(before.profit);
  expect(productPerformance(archived,p.id).history).toHaveLength(productPerformance(state,p.id).history.length);
 });
 it("derives Studio client performance from linked project transactions exactly once",()=>{
  const state=seed();
  const client=state.clients.find(c=>c.name.includes("Harbour"))!;
  const projects=projectsForClient(state,client);
  const ids=new Set(projects.map(p=>p.id));
  const matched=state.transactions.filter(t=>t.projectId && ids.has(t.projectId));
  const actual=clientPerformance(state,client.id);
  expect(actual.revenue).toBe(pnl(matched).revenue);
  expect(actual.profit).toBe(pnl(matched).profit);
  expect(actual.projects.length).toBe(projects.length);
 });
 it("separates Studio project contract value from recognized ledger revenue",()=>{
  const state=seed(),p=state.projects.find(p=>p.status==="proposal")!;
  const finances=projectFinancials(state,p.id);
  expect(finances.contractReporting).toBeGreaterThan(0);
  expect(finances.revenue).toBe(pnl(state.transactions.filter(t=>t.projectId===p.id)).revenue);
  expect(finances.unbilled).toBeGreaterThanOrEqual(0);
  expect(projectPerformance(state,p.id).finances).toEqual(finances);
 });
 it("Studio summary uses a single set of unit transactions rather than summing project cards",()=>{
  const state=seed(),s=studioSummary(state);
  const studioRows=state.transactions.filter(t=>t.businessUnitId==="bu-studio");
  expect(s.all.revenue).toBe(pnl(studioRows).revenue);
  expect(s.all.expenses).toBe(pnl(studioRows).expenses);
  expect(s.outstanding).toBe(studioRows.filter(t=>t.type==="income"&&(t.status==="pending"||t.status==="overdue"))
   .reduce((acc,t)=>acc+t.reportingAmountMinor,0));
 });
 it("allows deletion only for unlinked discovery leads and never for delivered project history",()=>{
  const state=seed();
  const delivered=state.projects.find(p=>p.status==="maintenance")!;
  expect(canDeleteProject(state,delivered.id)).toBe(false);
  const potential=state.projects.find(p=>p.status==="lead")!;
  const copy={...state,
    transactions:state.transactions.filter(t=>t.projectId!==potential.id),
    tasks:state.tasks.filter(t=>t.projectId!==potential.id),
    recurring:state.recurring.filter(t=>t.projectId!==potential.id),
    milestones:state.milestones.filter(t=>t.projectId!==potential.id)};
  expect(canDeleteProject(copy,potential.id)).toBe(true);
  const joined={...copy,tasks:[...copy.tasks,{id:"linked",title:"Test",status:"todo" as const,priority:"low" as const,kind:"task" as const,projectId:potential.id,createdAt:"2026-10-31T00:00:00Z"}]};
  expect(canDeleteProject(joined,potential.id)).toBe(false);
 });
 it("tracks pending versus paid Studio payments without inflating earned revenue",()=>{
  const state=seed();
  const project=state.projects[0]!;
  const tx:Transaction={id:"phase3-sample",date:"2026-10-21",type:"income",amountMinor:10000,currency:"LKR",fxRate:1,
    reportingAmountMinor:10000,businessUnitId:"bu-studio",projectId:project.id,accountId:state.accounts[0]!.id,
    paymentMethod:"bank_transfer",description:"Demo milestone invoice",status:"pending",tags:[],createdAt:"2026-10-21T00:00:00Z"};
  const pending={...state,transactions:[...state.transactions,tx]};
  const paid={...state,transactions:[...state.transactions,{...tx,status:"paid" as const}]};
  expect(projectFinancials(pending,project.id).revenue).toBe(projectFinancials(paid,project.id).revenue);
  expect(projectFinancials(paid,project.id).received).toBe(projectFinancials(pending,project.id).received+10000);
 });
 it("validates HTTPS project links and ISO dates",()=>{
  expect(validWebsite("https://ryzova.com/path")).toBe(true);
  expect(validWebsite("http://ryzova.com")).toBe(false);
  expect(validWebsite("https://user:pass@ryzova.com")).toBe(false);
  expect(validDate("2026-02-29")).toBe(false);
  expect(validDate("2028-02-29")).toBe(true);
 });
});
