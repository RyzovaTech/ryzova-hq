/**
 * Ryzova HQ Phase 4 — pure business-intelligence selectors.
 * Inputs are browser-only fictional records. Never treat a forecast as earned
 * revenue or a subjective value estimate as an independent company valuation.
 */
import { bucketKey, bucketKeys, bucketLabel, parse, resolveRange, todayISO } from "./dates";
import { currentRate, monthlyEquivalent, pnl, scenarioEstimate, timeSeries } from "./calc";
import { pctChange } from "./money";
import type { ChartConfiguration, ChartMetric, ChartSource, HQState, ProductMetricSnapshot, Transaction, ValuationSnapshot } from "./types";

export type BIUnit = "money" | "people" | "percent";
export interface DataPoint { key: string; label: string; value: number | null }
export interface BIPreview { points: DataPoint[]; unit: BIUnit; note: string; total: number | null; currency: string }
const TRANSACTION_METRICS:ChartMetric[]=["revenue","expenses","profit","cash_in"];
const USER_METRICS:ChartMetric[]=["mau","total_users","paid_users","new_registrations","retention","churn"];
const FORECAST_METRICS:ChartMetric[]=["mrr","arr"];
export const BI_METRIC_OPTIONS: {source:ChartSource;value:ChartMetric;label:string}[]=[
 {source:"transactions",value:"revenue",label:"Recorded revenue"},
 {source:"transactions",value:"expenses",label:"Recorded expenses"},
 {source:"transactions",value:"profit",label:"Net contribution"},
 {source:"transactions",value:"cash_in",label:"Paid customer receipts (net refunds)"},
 {source:"user_metrics",value:"mau",label:"Monthly active users (sum of products)"},
 {source:"user_metrics",value:"total_users",label:"Registered users (product totals)"},
 {source:"user_metrics",value:"paid_users",label:"Paid users (product totals)"},
 {source:"user_metrics",value:"new_registrations",label:"New user registrations"},
 {source:"user_metrics",value:"retention",label:"Recorded retention (%)"},
 {source:"user_metrics",value:"churn",label:"Recorded churn (%)"},
 {source:"valuations",value:"valuation",label:"Manually entered valuation"},
 {source:"recurring",value:"mrr",label:"MRR commitment forecast"},
 {source:"recurring",value:"arr",label:"ARR commitment run-rate"},
];
export const chartUnit=(m:ChartMetric):BIUnit=>USER_METRICS.includes(m)?m==="retention"||m==="churn"?"percent":"people":"money";
export const chartSourceFor=(m:ChartMetric):ChartSource=>m==="valuation"?"valuations":FORECAST_METRICS.includes(m)?"recurring":USER_METRICS.includes(m)?"user_metrics":"transactions";
export const metricLabel=(m:ChartMetric)=>BI_METRIC_OPTIONS.find(x=>x.value===m)?.label??m;

export function validChart(state:HQState,c:ChartConfiguration):string|null {
 if(!c.name.trim()||c.name.trim().length>80) return "Chart title must be 1–80 characters.";
 if(chartSourceFor(c.metric)!==c.source) return "Metric and data source are incompatible.";
 if(!state.currencies.some(x=>x.code===c.currency)) return "Unsupported chart currency.";
 if(c.filters.productId&&!state.products.some(x=>x.id===c.filters.productId))return "Unknown product filter.";
 if(c.filters.businessUnitId&&!state.businessUnits.some(x=>x.id===c.filters.businessUnitId))return "Unknown business-unit filter.";
 if(c.filters.categoryId&&!state.categories.some(x=>x.id===c.filters.categoryId))return "Unknown category filter.";
 if((c.source==="user_metrics"||c.source==="valuations") && (c.dimension==="category"||c.dimension==="business_unit")) return "This data source supports time or product comparisons only.";
 if(c.source==="recurring" && (c.dimension==="time"||c.dimension==="category"))return "A current recurring forecast has no historical time series or category view.";
 if(c.source==="valuations"&&c.filters.businessUnitId)return "Valuation snapshots do not have business units.";
 if(c.source==="valuations"&&c.dimension==="time"&&c.filters.productId)return "Company-valuation history cannot use a product filter. Use product comparison instead.";
 if(c.dimension==="time"&&c.grouping==="day"){
  const range=referenceRange(state,c);
  const days=(Date.parse(range.to+"T12:00:00Z")-Date.parse(range.from+"T12:00:00Z"))/86400000;
  if(!Number.isFinite(days)||days>1900||days<0)return "This period is too large for daily grouping. Choose week or month.";
 }
 if(c.source!=="transactions"&&c.filters.categoryId)return "Category filters only apply to ledger transactions.";
 if(c.source==="recurring"&&c.filters.categoryId)return "Category filters cannot be applied to this forecast.";
 if(c.dimension==="time"&&c.chartType==="donut")return "Use a line, bar or area chart for time trends.";
 return null;
}
const referenceRange=(state:HQState,c:ChartConfiguration)=>c.dateRange==="custom"?state.ui.dateRange:resolveRange(c.dateRange,todayISO());
const ratio=(state:HQState,c:ChartConfiguration)=>currentRate(state,state.reportingCurrency,c.currency);
const toMetricValue=(t:Transaction[],metric:ChartMetric)=>{
 const x=pnl(t);
 switch(metric){
  case "revenue":return x.revenue;
  case "expenses":return x.expenses;
  case "profit":return x.profit;
  case "cash_in":return x.cashReceipts;
  default:return 0;
 }
};
function scopedTxs(state:HQState,c:ChartConfiguration) {
 const range=referenceRange(state,c);
 return state.transactions.filter(t=>t.date>=range.from&&t.date<=range.to)
  .filter(t=>!c.filters.productId||t.productId===c.filters.productId)
  .filter(t=>!c.filters.businessUnitId||t.businessUnitId===c.filters.businessUnitId)
  .filter(t=>!c.filters.categoryId||t.categoryId===c.filters.categoryId);
}
const addPoint=(key:string,label:string,value:number|null):DataPoint=>({key,label,value});
const percentMetrics:Partial<Record<ChartMetric,keyof ProductMetricSnapshot>>={retention:"retentionPct",churn:"churnPct"};
const countMetrics:Partial<Record<ChartMetric,keyof ProductMetricSnapshot>>={mau:"mau",total_users:"totalUsers",paid_users:"paidUsers",new_registrations:"newRegistrations"};
function metricOf(m:ProductMetricSnapshot,key:ChartMetric):number|null {
 const attr=percentMetrics[key]??countMetrics[key];
 const x=attr?m[attr]:null;
 return typeof x==="number"&&Number.isFinite(x)?x:null;
}
/** Latest monthly snapshot per product per interval (not sum of repeated snapshots). */
function latestMetricRows(state:HQState,c:ChartConfiguration):ProductMetricSnapshot[] {
 const range=referenceRange(state,c);
 const relevant=state.metrics.filter(m=>m.period==="monthly"&&m.date>=range.from&&m.date<=range.to
   &&(!c.filters.productId||m.productId===c.filters.productId)).sort((a,b)=>b.date.localeCompare(a.date));
 const latest=new Map<string,ProductMetricSnapshot>();
 for(const m of relevant){
  const period=c.dimension==="product"?"latest":bucketKey(m.date,c.grouping);
  const key=m.productId+"|"+period;
  if(!latest.has(key))latest.set(key,m);
 }
 return [...latest.values()];
}
const emptyNote=(metric:ChartMetric)=>metric==="retention"||metric==="churn"
 ?"Only manually recorded percentages are shown; multi-product percentage trends use an unweighted mean of available snapshots. No cohort retention/churn is inferred from MAU."
 :"Summed per-product snapshots can double-count people who use multiple products.";

export function buildChart(state:HQState,c:ChartConfiguration):BIPreview {
 const error=validChart(state,c);
 const unit=chartUnit(c.metric);
 if(error) return {points:[],total:null,unit,currency:c.currency,note:error};
 const fx=ratio(state,c);
 const money=(v:number)=>v*fx/100; // reporting minor units -> selected currency major units
 const range=referenceRange(state,c);
 if(c.source==="transactions"){
  const txs=scopedTxs(state,c);
  const measure=(rows:Transaction[])=>money(toMetricValue(rows,c.metric));
  if(c.dimension==="time"){
   const time=timeSeries(txs,range,c.grouping);
   const points=time.map(x=>addPoint(x.key,x.label,measure(txs.filter(t=>bucketKey(t.date,c.grouping)===x.key))));
   return {points,total:measure(txs),unit,currency:c.currency,note:"Recorded income/expenses may include unpaid invoices; cash receipts require paid status. Historical FX is frozen."};
  }
  const options=c.dimension==="product"
   ?state.products.map(p=>({id:p.id,label:p.name}))
   :c.dimension==="category"
   ?state.categories.map(k=>({id:k.id,label:k.name}))
   :state.businessUnits.map(b=>({id:b.id,label:b.name}));
  const keyOf=(t:Transaction)=>c.dimension==="product"?t.productId:c.dimension==="category"?t.categoryId:t.businessUnitId;
  const points=options.map(x=>addPoint(x.id,x.label,measure(txs.filter(t=>keyOf(t)===x.id))));
  if(c.dimension!=="business_unit"){
   const missing=txs.filter(t=>!keyOf(t));
   if(missing.length)points.push(addPoint("_unassigned","Unassigned / shared",measure(missing)));
  }
  return {points:points.filter(x=>x.value!==0),total:measure(txs),unit,currency:c.currency,note:"Linked amounts come from one central ledger. Shared/unassigned entries are not distributed arbitrarily."};
 }
 if(c.source==="user_metrics"){
  const latest=latestMetricRows(state,c);
  const metricValue=(rows:ProductMetricSnapshot[])=>{
   const values=rows.map(m=>metricOf(m,c.metric)).filter((v):v is number=>v!==null);
   if(!values.length)return null;
   return c.metric==="retention"||c.metric==="churn"?values.reduce((a,b)=>a+b,0)/values.length:values.reduce((a,b)=>a+b,0);
  };
  const points=c.dimension==="time"
   ?bucketKeys(range,c.grouping).map(key=>addPoint(key,bucketLabel(key,c.grouping),metricValue(latest.filter(m=>bucketKey(m.date,c.grouping)===key))))
   :state.products.filter(p=>!c.filters.productId||p.id===c.filters.productId).map(p=>addPoint(p.id,p.name,metricValue(latest.filter(m=>m.productId===p.id))));
  return {points,total:c.dimension==="time"?points.filter(p=>p.value!==null).at(-1)?.value??null:metricValue(latest),unit,currency:c.currency,note:emptyNote(c.metric)};
 }
 if(c.source==="valuations"){
  const relevant=state.valuations.filter(v=>v.date>=range.from&&v.date<=range.to)
    .filter(v=>c.dimension==="product"?v.subjectType==="product":v.subjectType==="company")
    .filter(v=>!c.filters.productId||v.subjectId===c.filters.productId).sort((a,b)=>b.date.localeCompare(a.date));
  const byGroup=(items:ValuationSnapshot[])=>items[0]?money(items[0].reportingAmountMinor):null;
  const points=c.dimension==="time"
   ?bucketKeys(range,c.grouping).map(key=>addPoint(key,bucketLabel(key,c.grouping),byGroup(relevant.filter(v=>bucketKey(v.date,c.grouping)===key))))
   :state.products.filter(p=>!c.filters.productId||p.id===c.filters.productId)
      .map(p=>addPoint(p.id,p.name,byGroup(relevant.filter(v=>v.subjectId===p.id))));
  return {points,total:c.dimension==="time"?points.filter(p=>p.value!==null).at(-1)?.value??null:null,unit,currency:c.currency,
   note:"Self-entered estimates only. Company valuation is NOT the sum of product valuation snapshots. No investment-market verification."};
 }
 // Current recurring forecasts are point-in-time commitments; not a historical trend.
 const rules=state.recurring.filter(r=>r.active&&r.type==="income")
   .filter(r=>!c.filters.productId||r.productId===c.filters.productId)
   .filter(r=>!c.filters.businessUnitId||r.businessUnitId===c.filters.businessUnitId);
 const measure=(items:typeof rules)=>money(items.reduce((sum,r)=>sum+monthlyEquivalent(r,currentRate(state,r.currency,state.reportingCurrency))*(c.metric==="arr"?12:1),0));
 const options=c.dimension==="product"?state.products.map(p=>({id:p.id,label:p.name})):state.businessUnits.map(b=>({id:b.id,label:b.name}));
 const keyOf=(r:typeof rules[number])=>c.dimension==="product"?r.productId:r.businessUnitId;
 const points=options.map(x=>addPoint(x.id,x.label,measure(rules.filter(r=>keyOf(r)===x.id))));
 if(c.dimension==="product"&&rules.some(r=>!r.productId))points.push(addPoint("_unassigned","Studio / unassigned",measure(rules.filter(r=>!r.productId))));
 return {points:points.filter(x=>x.value!==0),total:measure(rules),unit,currency:c.currency,note:"MRR/ARR is a CURRENT recurring-rule forecast using manual sample FX. It is not booked, billed or collected revenue."};
}

export interface GrowthScore {
 productId:string; productName:string; date:string|null; totalUsers:number|null; dau:number|null; wau:number|null; mau:number|null;
 paidUsers:number|null; newRegistrations:number|null; retention:number|null; churn:number|null; mauChangePct:number|null;
}
export function growthScore(state:HQState,asOf:string=todayISO()):GrowthScore[]{
 return state.products.map(p=>{
  const snaps=state.metrics.filter(m=>m.productId===p.id&&m.period==="monthly"&&m.date<=asOf)
    .sort((a,b)=>b.date.localeCompare(a.date));
  const uniqueByMonth=snaps.filter((m,i,a)=>a.findIndex(x=>x.date.slice(0,7)===m.date.slice(0,7))===i);
  const last=uniqueByMonth[0],prev=uniqueByMonth[1];
  const growth=last?.mau!==undefined&&prev?.mau!==undefined?pctChange(last.mau,prev.mau):null;
  return {productId:p.id,productName:p.name,date:last?.date??null,
   totalUsers:last?.totalUsers??null,dau:last?.dau??null,wau:last?.wau??null,mau:last?.mau??null,
   paidUsers:last?.paidUsers??null,newRegistrations:last?.newRegistrations??null,
   retention:last?.retentionPct??null,churn:last?.churnPct??null,mauChangePct:growth};
 });
}
export function growthTotals(state:HQState,asOf:string=todayISO()){
 const rows=growthScore(state,asOf).filter(x=>x.date!==null);
 const sum=(key:"mau"|"paidUsers"|"newRegistrations")=>rows.reduce((a,x)=>a+(x[key]??0),0);
 return {coveredProducts:rows.length,allProducts:state.products.length,sumMAU:sum("mau"),sumPaid:sum("paidUsers"),sumNew:sum("newRegistrations"),
  retentionCoverage:rows.filter(x=>x.retention!==null).length,churnCoverage:rows.filter(x=>x.churn!==null).length};
}
export function recurringForecast(state:HQState) {
 const active=state.recurring.filter(r=>r.active);
 const measure=(type:"income"|"expense")=>active.filter(r=>r.type===type)
  .reduce((a,r)=>a+monthlyEquivalent(r,currentRate(state,r.currency,state.reportingCurrency)),0);
 const mrrMinor=measure("income"),costMinor=measure("expense");
 return {mrrMinor,arrMinor:mrrMinor*12,costMinor,netMinor:mrrMinor-costMinor,incomeRules:active.filter(r=>r.type==="income").length,
   expenseRules:active.filter(r=>r.type==="expense").length};
}
export type DecisionSignal={id:string;level:"info"|"watch";title:string;detail:string;source:string};
export function founderSignals(state:HQState,asOf:string=todayISO()):DecisionSignal[] {
 const range=state.ui.dateRange;
 const active=state.transactions.filter(t=>t.date>=range.from&&t.date<=range.to);
 const booked=pnl(active);
 const unpaid=active.filter(t=>t.type==="income"&&t.status==="overdue")
   .reduce((a,t)=>a+t.reportingAmountMinor,0);
 const watch:DecisionSignal[]=[];
 if(unpaid>0)watch.push({id:"overdue",level:"watch",title:"Overdue receivables need review",detail:"Recorded overdue invoices: "+unpaid/100+" "+state.reportingCurrency,source:"Finance ledger"});
 if(booked.revenue>0&&booked.expenses>booked.revenue)watch.push({id:"loss",level:"watch",title:"Expenses exceed recorded revenue",detail:"Selected period has negative net contribution. Review one-off versus recurring costs.",source:"Finance ledger"});
 const stale=state.products.filter(p=>!state.metrics.some(m=>m.productId===p.id&&m.period==="monthly"&&m.date>=asOf.slice(0,7)+"-01"&&m.date<=asOf));
 if(stale.length)watch.push({id:"metric-coverage",level:"info",title:"Some product metrics are missing",detail:stale.length+" products have no recorded snapshot in the current month. Zero should not be assumed.",source:"Manual user metrics"});
 const risk=state.milestones.filter(m=>m.status==="at_risk");
 if(risk.length)watch.push({id:"milestones",level:"watch",title:"Milestones flagged at risk",detail:risk.length+" milestones currently need attention.",source:"Operations"});
 const estimate=state.valuations.filter(v=>v.subjectType==="company").sort((a,b)=>b.date.localeCompare(a.date))[0];
 if(estimate)watch.push({id:"valuation",level:"info",title:"Company estimate is self-reported",detail:"Latest estimate dated "+estimate.date+"; preserve method, assumptions and confidence when sharing.",source:"Valuation snapshots"});
 return watch;
}
