import { cashBalance, cashEffect, filterRange, pnl, type PnL } from "./calc";
import { previousRange } from "./dates";
import type { DateRange, HQState, Transaction } from "./types";

export function periodFinancials(state:HQState,range:DateRange=state.ui.dateRange){
  const transactions=filterRange(state.transactions,range);
  return {transactions, totals:pnl(transactions), previous:pnl(filterRange(state.transactions,previousRange(range))),
    openingCash:cashBalance(state,range.from)-transactions.filter(t=>t.date===range.from).reduce((s,t)=>s+cashEffect(t),0),
    closingCash:cashBalance(state,range.to), cashMovement:transactions.reduce((s,t)=>s+cashEffect(t),0)};
}

export type Allocation = {id:string;name:string;kind:"project"|"client"|"general"|"unlinked";totals:PnL};
export function financialAllocation(state:HQState,range:DateRange=state.ui.dateRange):Allocation[]{
  const groups=new Map<string,{id:string;name:string;kind:Allocation["kind"];rows:Transaction[]}>();
  for(const t of filterRange(state.transactions,range)){
    const p=state.products.find(p=>p.id===t.productId), client=state.projects.find(p=>p.id===t.projectId);
    const linked=p&&!t.projectId?{id:"product:"+p.id,name:p.name,kind:"project" as const}:client&&!t.productId?{id:"studio:"+client.id,name:client.name,kind:"client" as const}:t.productId||t.projectId?{id:"unlinked",name:"Unresolved project links",kind:"unlinked" as const}:{id:"general",name:"Ryzova General",kind:"general" as const};
    const group=groups.get(linked.id)??{...linked,rows:[]};
    group.rows.push(t);groups.set(linked.id,group);
  }
  return [...groups.values()].map(({rows,...g})=>({...g,totals:pnl(rows)})).sort((a,b)=>b.totals.revenue-a.totals.revenue||a.name.localeCompare(b.name));
}

export function monthlyReport(state:HQState,year:number){
  return Array.from({length:12},(_,i)=>{
    const month=year+"-"+String(i+1).padStart(2,"0");
    return {month,...pnl(state.transactions.filter(t=>t.date.startsWith(month)))};
  });
}

/** Actual trailing-year ledger inputs, not a company valuation or forecast. */
export function valuationEvidence(state:HQState,asOf:string,productId?:string){
  const end=new Date(asOf+"T00:00:00Z");
  if(!Number.isFinite(end.getTime())||end.toISOString().slice(0,10)!==asOf) throw new Error("Invalid valuation evidence date.");
  const start=new Date(end);start.setUTCDate(1);start.setUTCMonth(start.getUTCMonth()-11);
  const from=start.toISOString().slice(0,10);
  const rows=state.transactions.filter(t=>t.date>=from&&t.date<=asOf&&(!productId||t.productId===productId));
  const totals=pnl(rows);
  return {from,to:asOf,totals,recordCount:rows.filter(t=>t.status!=="cancelled"&&(t.type==="income"||t.type==="expense"||t.type==="refund")).length,margin:totals.revenue>0?totals.profit/totals.revenue*100:null};
}
