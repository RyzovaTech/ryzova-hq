import { useState } from "react";
import { AlertTriangle, ArrowUpRight, Download, FileBarChart2, Layers3, TrendingUp } from "lucide-react";
import { byBusinessUnit, currentRate, mrr, pnl } from "@/lib/hq/calc";
import { founderSignals, growthScore, recurringForecast } from "@/lib/hq/intelligence";
import { monthComparison, monthlyReview } from "@/lib/hq/finance-reports";
import { downloadCSV } from "@/lib/hq/csv";
import { todayISO } from "@/lib/hq/dates";
import { pctChange, formatNumber } from "@/lib/hq/money";
import type { HQState } from "@/lib/hq/types";
import { ChartStudio } from "./chart-studio";
import { Card, CardTitle, displayMoney, Empty, PageTitle, buttonPrimary, buttonSecondary, inputClass } from "./shared";

export function AnalyticsIntelligence({state}:{state:HQState}){
 const fx=currentRate(state,state.reportingCurrency,state.ui.displayCurrency);
 const recurring=recurringForecast(state);
 const txs=state.transactions.filter(t=>t.date>=state.ui.dateRange.from&&t.date<=state.ui.dateRange.to);
 const sums=pnl(txs);
 const netMargin=sums.revenue!==0?sums.profit/sums.revenue*100:null;
 const units=byBusinessUnit(state,state.ui.dateRange);
 return <div>
  <PageTitle eyebrow="Intelligence / Analytics" title="Business intelligence"
   subtitle="Company-wide reports, practical custom charts and transparent financial signals — all derived from the shared fictional ledger."/>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   {([
    ["Recorded revenue",displayMoney(state,sums.revenue,true),"Selected-period income less refunds"],
    ["Net contribution",displayMoney(state,sums.profit,true),"Recorded revenue minus recorded costs"],
    ["Net margin",netMargin===null?"Not meaningful":netMargin.toFixed(1)+"%","Profit divided by period revenue"],
    ["Recurring MRR forecast",displayMoney(state,recurring.mrrMinor,true),"Active recurring rules; not actual invoices"],
   ] as const).map(([title,value,hint])=><Card key={title} className="p-5"><p className="text-xs text-muted-foreground">{title}</p><p className="mt-2 text-2xl font-semibold">{value}</p><p className="mt-2 text-[11px] text-muted-foreground">{hint}</p></Card>)}
  </div>
  <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1fr]">
   <Card className="p-5 sm:p-6"><CardTitle title="Business-unit performance" subtitle={"Selected period · "+state.ui.displayCurrency+" at display conversion rate"}/>
    <div className="mt-4 overflow-auto"><table className="w-full min-w-[430px] text-xs">
     <thead className="border-b border-border/60 text-[10px] text-muted-foreground"><tr><th className="py-3 text-left">Division</th><th className="py-3 text-right">Revenue</th><th className="py-3 text-right">Expenses</th><th className="py-3 text-right">Contribution</th></tr></thead>
     <tbody className="divide-y divide-border/60">{units.map(u=><tr key={u.id}><td className="py-3 font-medium">{u.name}</td><td className="py-3 text-right">{displayMoney(state,u.revenue,true)}</td><td className="py-3 text-right">{displayMoney(state,u.expenses,true)}</td><td className="py-3 text-right font-semibold">{displayMoney(state,u.profit,true)}</td></tr>)}</tbody>
    </table></div><p className="mt-3 text-[11px] text-muted-foreground">Shared expenses remain under their recorded business unit and are not distributed to products without explicit allocation.</p>
   </Card>
   <Card className="p-5 sm:p-6"><CardTitle title="Recurring commitments" subtitle="Current active rules, annualized for planning — not booked or guaranteed revenue."/>
    <div className="mt-4 grid grid-cols-2 gap-4">
     {([
      ["MRR forecast",recurring.mrrMinor],["ARR run-rate",recurring.arrMinor],
      ["Monthly recurring costs",recurring.costMinor],["Monthly forecast net",recurring.netMinor],
     ] as const).map(([name,v])=><div key={name}><p className="text-[11px] text-muted-foreground">{name}</p><p className="mt-2 text-xl font-semibold">{displayMoney(state,v,true)}</p></div>)}
    </div><p className="mt-5 text-[11px] text-muted-foreground">{recurring.incomeRules} income and {recurring.expenseRules} cost rules · Sample USD/LKR rates used where needed.</p>
   </Card>
  </div>
  <div className="mt-6"><ChartStudio state={state}/></div>
  <p className="mt-5 text-xs text-muted-foreground">All BI numbers above are fictional demo data. Currency display uses manually maintained rates, not a verified historical market series.</p>
 </div>;
}
export function FounderDecisionReport({state}:{state:HQState}){
 const [month,setMonth]=useState(todayISO().slice(0,7));
 const monthRows=monthlyReview(state,month,12);
 const compare=monthComparison(state,month);
 const unit=byBusinessUnit(state,state.ui.dateRange);
 const growth=growthScore(state);
 const signals=founderSignals(state);
 const products=state.products.map(p=>{
  const txs=state.transactions.filter(t=>t.productId===p.id && t.date>=state.ui.dateRange.from&&t.date<=state.ui.dateRange.to);
  const totals=pnl(txs);
  const latest=growth.find(g=>g.productId===p.id);
  return {id:p.id,name:p.name,status:p.status,revenue:totals.revenue,expenses:totals.expenses,profit:totals.profit,mrr:mrr(state,{productId:p.id}),mau:latest?.mau??null};
 });
 const change=pctChange(compare.current.revenue,compare.previous.revenue);
 const exportReport=()=>downloadCSV("ryzova-hq-founder-report-"+month+".csv",[
  ...monthRows.map(x=>({section:"monthly",subject:x.label,date:x.from,metric:"revenue",value_minor:x.revenue,notes:"Fictional demo, reporting LKR"})),
  ...monthRows.map(x=>({section:"monthly",subject:x.label,date:x.from,metric:"expenses",value_minor:x.expenses,notes:"Fictional demo, reporting LKR"})),
  ...monthRows.map(x=>({section:"monthly",subject:x.label,date:x.from,metric:"profit",value_minor:x.profit,notes:"Fictional demo, reporting LKR"})),
  ...products.map(p=>({section:"product",subject:p.name,date:state.ui.dateRange.to,metric:"profit",value_minor:p.profit,notes:"Product-linked transactions only; excludes shared company costs"})),
  ...unit.map(u=>({section:"division",subject:u.name,date:state.ui.dateRange.to,metric:"revenue",value_minor:u.revenue,notes:"Ledger-based, not audited"})),
 ]);
 return <div className="space-y-4">
  <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-gold">Executive / Founder review</p><h2 className="mt-2 text-xl font-semibold">Decision report</h2><p className="mt-1 text-xs text-muted-foreground">A readable summary, not automated investment advice or audited accounts.</p></div>
   <div className="flex flex-wrap items-center gap-2"><input type="month" className={inputClass+" !w-[160px]"} aria-label="Executive review month" value={month} onChange={e=>setMonth(e.target.value)}/><button className={buttonSecondary} onClick={exportReport}><Download size={14}/> Export</button></div>
  </div>
  <div className="grid gap-3 sm:grid-cols-3">
   <Card className="p-5"><p className="text-xs text-muted-foreground">Selected month revenue</p><p className="mt-2 text-2xl font-semibold">{displayMoney(state,compare.current.revenue,true)}</p><p className="mt-2 text-[11px] text-muted-foreground">MoM change: {change===null?"No baseline":(change>0?"+":"")+change.toFixed(1)+"%"}</p></Card>
   <Card className="p-5"><p className="text-xs text-muted-foreground">Selected month net contribution</p><p className="mt-2 text-2xl font-semibold">{displayMoney(state,compare.current.profit,true)}</p><p className="mt-2 text-[11px] text-muted-foreground">Includes unpaid recorded items</p></Card>
   <Card className="p-5"><p className="text-xs text-muted-foreground">Paid cash inflows (all sources)</p><p className="mt-2 text-2xl font-semibold">{displayMoney(state,compare.current.cashIn,true)}</p><p className="mt-2 text-[11px] text-muted-foreground">Includes capital/adjustments; not equal to customer revenue or profit</p></Card>
  </div>
  <Card className="p-5 sm:p-6"><CardTitle title="Founder attention queue" subtitle="Rule-based signals from records — verify against real evidence before acting."/>
   <div className="mt-4 space-y-2">{signals.map(s=><div key={s.id} className="flex gap-3 rounded-xl border border-border/70 p-3.5">
     {s.level==="watch"?<AlertTriangle size={17} className="shrink-0 text-gold"/>:<Layers3 size={17} className="shrink-0 text-muted-foreground"/>}
     <div><p className="text-xs font-semibold">{s.title}</p><p className="mt-1 text-[11px] text-muted-foreground">{s.detail}</p><p className="mt-1 text-[10px] text-muted-foreground">Source: {s.source}</p></div>
    </div>)}{!signals.length&&<Empty title="No recorded issues flagged" detail="This does not guarantee a healthy business; it reflects only available demo records."/>}</div>
  </Card>
  <Card className="p-5 sm:p-6"><CardTitle title="Product performance matrix" subtitle="Revenue and costs linked directly to products in the selected header date range; excludes unallocated shared overhead."/>
   <div className="mt-4 overflow-auto"><table className="w-full min-w-[780px] text-left text-xs"><thead className="border-b border-border/70 text-[10px] text-muted-foreground"><tr><th className="py-3">Product</th><th className="py-3">Status</th><th className="py-3 text-right">Revenue</th><th className="py-3 text-right">Costs</th><th className="py-3 text-right">Contribution</th><th className="py-3 text-right">MRR forecast</th><th className="py-3 text-right">Latest MAU</th></tr></thead>
    <tbody className="divide-y divide-border/50">{products.map(p=><tr key={p.id}><td className="py-3 font-semibold">{p.name}</td><td className="py-3 text-muted-foreground capitalize">{p.status.replaceAll("_"," ")}</td><td className="py-3 text-right">{displayMoney(state,p.revenue,true)}</td><td className="py-3 text-right">{displayMoney(state,p.expenses,true)}</td><td className="py-3 text-right">{displayMoney(state,p.profit,true)}</td><td className="py-3 text-right">{displayMoney(state,p.mrr,true)}</td><td className="py-3 text-right">{p.mau===null?"Not recorded":formatNumber(p.mau)}</td></tr>)}</tbody></table></div>
   <p className="mt-3 text-[11px] text-muted-foreground">MRR is active recurring-rule forecast; it does not represent actual collected receipts. Latest MAU is per-product, not a deduplicated company user count.</p>
  </Card>
  <Card className="p-5 sm:p-6"><CardTitle title="Monthly executive comparison" subtitle="Twelve recorded months in reporting currency; no projections mixed into actual ledger reports."/>
    <div className="mt-4 max-h-80 overflow-auto"><table className="w-full min-w-[480px] text-left text-xs"><thead className="border-b border-border/70 text-[10px] text-muted-foreground"><tr><th className="py-3">Month</th><th className="py-3 text-right">Revenue</th><th className="py-3 text-right">Expenses</th><th className="py-3 text-right">Net contribution</th></tr></thead>
     <tbody className="divide-y divide-border/50">{monthRows.map(r=><tr key={r.from}><td className="py-2.5">{r.label}</td><td className="py-2.5 text-right">{displayMoney(state,r.revenue,true)}</td><td className="py-2.5 text-right">{displayMoney(state,r.expenses,true)}</td><td className="py-2.5 text-right">{displayMoney(state,r.profit,true)}</td></tr>)}</tbody>
    </table></div>
  </Card>
  <p className="text-xs text-muted-foreground">Fictional sample numbers, entered manually in the browser; use this only to evaluate the Ryzova HQ interface, not real business health.</p>
 </div>;
}
