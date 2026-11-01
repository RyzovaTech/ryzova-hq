import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { buildChart, chartSourceFor, founderSignals, growthScore, growthTotals, recurringForecast, validChart } from "./intelligence";
import { mrr, pnl } from "./calc";
import { resolveRange, todayISO } from "./dates";
import type { ChartConfiguration, HQState, ProductMetricSnapshot, ValuationSnapshot } from "./types";

const seed=()=>createSeed("2026-10-31");
const config=(overrides:Partial<ChartConfiguration>={}):ChartConfiguration=>({
 id:"test-chart",name:"BI test",source:"transactions",metric:"revenue",dimension:"time",chartType:"bar",grouping:"month",
 dateRange:"12m",currency:"LKR",filters:{},onDashboard:false,createdAt:"2026-10-31T00:00:00Z",...overrides,
});
describe("Phase 4 BI accuracy & traceability",()=>{
 it("uses a single ledger for time-based revenue, including refunds but excluding owner capital and transfers",()=>{
  const state=seed(),c=config();
  const result=buildChart(state,c);
  const range=resolveRange(c.dateRange,todayISO());
  const r=state.transactions.filter(t=>t.date>=range.from&&t.date<=range.to);
  expect(result.unit).toBe("money");
  expect(result.points.length).toBeGreaterThan(0);
  expect(result.total).toBeCloseTo(pnl(r).revenue/100,2);
  expect(result.points.reduce((a,p)=>a+(p.value??0),0)).toBeCloseTo(result.total!,2);
 });
 it("includes unassigned shared entries when segmenting by product rather than losing revenue",()=>{
  const state=seed(),c=config({dimension:"product",chartType:"donut"});
  const result=buildChart(state,c);
  expect(result.points.reduce((a,p)=>a+(p.value??0),0)).toBeCloseTo(result.total!,2);
  expect(result.note).toMatch(/central ledger/);
 });
 it("keeps income and expenses distinct from current recurring MRR/ARR commitments",()=>{
  const state=seed(),forecast=recurringForecast(state);
  expect(forecast.mrrMinor).toBe(mrr(state));
  expect(forecast.arrMinor).toBe(forecast.mrrMinor*12);
  const c=config({source:"recurring",metric:"arr",dimension:"business_unit"});
  const result=buildChart(state,c);
  expect(result.total).toBeCloseTo(forecast.arrMinor/100,2);
  expect(result.note).toMatch(/not booked/);
  const actual=buildChart(state,config()).total;
  expect(typeof actual).toBe("number");
 });
 it("rejects invalid chart source, time-based donut and historical recurring charts",()=>{
  const state=seed();
  expect(validChart(state,config({source:"valuations",metric:"revenue"}))).toMatch(/incompatible/i);
  expect(validChart(state,config({chartType:"donut"}))).toMatch(/time/i);
  expect(validChart(state,config({source:"recurring",metric:"mrr",dimension:"time"}))).toMatch(/historical/i);
  expect(validChart(state,config({filters:{productId:"bad"}}))).toMatch(/Unknown product/i);
  expect(validChart(state,config({source:"valuations",metric:"valuation",dimension:"time",filters:{productId:"p-epen"}}))).toMatch(/company-valuation/i);
  expect(validChart(state,config({dateRange:"all",grouping:"day"}))).toMatch(/too large/i);
 });
 it("does not turn missing retention or churn into fake zeroes",()=>{
  const state=seed(),p=state.products[0]!;
  state.metrics=state.metrics.filter(m=>m.productId!==p.id);
  const result=buildChart(state,config({source:"user_metrics",metric:"retention",dimension:"product",filters:{productId:p.id}}));
  expect(result.points[0]?.value).toBeNull();
  expect(result.total).toBeNull();
  expect(result.note).toMatch(/manually recorded/);
 });
 it("uses latest monthly measurement per product, not double-counted updates within month",()=>{
  const state=seed(); const p=state.products[0]!;
  state.metrics=state.metrics.filter(m=>m.productId!==p.id);
  const common:ProductMetricSnapshot={id:"m1",productId:p.id,date:"2026-09-15",period:"monthly",totalUsers:500,
    mau:120,dau:50,wau:70,newRegistrations:10,paidUsers:12,freeUsers:488,source:"manual"};
  state.metrics.push(common,{...common,id:"m2",date:"2026-09-30",mau:130},{...common,id:"m3",date:"2026-10-31",mau:150});
  const chart=buildChart(state,config({source:"user_metrics",metric:"mau",dimension:"time",filters:{productId:p.id}}));
  const september=chart.points.find(x=>x.key==="2026-09");
  expect(september?.value).toBe(130);
  const row=growthScore(state,"2026-10-31").find(x=>x.productId===p.id);
  expect(row?.mau).toBe(150);
  expect(row?.mauChangePct).toBeCloseTo((150-130)/130*100,5);
  expect(growthTotals(state,"2026-10-31").coveredProducts).toBeGreaterThan(0);
 });
 it("keeps manually entered product estimates separate from company valuation",()=>{
  const state=seed();
  state.valuations=[
   {id:"company-v",subjectType:"company",date:"2026-10-01",amountMinor:1_000_00,currency:"LKR",fxRate:1,
    reportingAmountMinor:1_000_00,mode:"manual",method:"Founder",assumptions:"Sample",confidence:"low"},
   {id:"product-v",subjectType:"product",subjectId:state.products[0]!.id,date:"2026-10-01",
    amountMinor:100_000_00,currency:"LKR",fxRate:1,reportingAmountMinor:100_000_00,
    mode:"manual",method:"Founder",assumptions:"Sample",confidence:"low"}
  ];
  const company=buildChart(state,config({source:"valuations",metric:"valuation",dimension:"time"}));
  expect(company.total).toBe(1000);
  expect(company.points.find(p=>p.key==="2026-10")?.value).toBe(1000);
  const products=buildChart(state,config({source:"valuations",metric:"valuation",dimension:"product"}));
  expect(products.points.find(p=>p.key===state.products[0]!.id)?.value).toBe(100000);
  expect(products.total).toBeNull();
 });
 it("returns explainable founder signals based on source records",()=>{
  const state=seed();const signals=founderSignals(state,"2026-10-31");
  expect(Array.isArray(signals)).toBe(true);
  for(const s of signals){expect(s.title.length).toBeGreaterThan(0);expect(s.source.length).toBeGreaterThan(0);}
 });
});
