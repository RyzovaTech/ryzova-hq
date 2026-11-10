import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { financeReviewTotals, monthComparison, monthlyReview, reviewPeriod } from "@/lib/hq/finance-reports";
import { pctChange } from "@/lib/hq/money";
import { currentRate } from "@/lib/hq/calc";
import { todayISO, toISO } from "@/lib/hq/dates";
import { downloadCSV } from "@/lib/hq/csv";
import type { HQState } from "@/lib/hq/types";
import { Card, CardTitle, displayMoney, inputClass, buttonSecondary } from "./shared";

export function FinanceReview({state}:{state:HQState}) {
 const [month,setMonth]=useState(todayISO().slice(0,7));
 const review=useMemo(()=>monthComparison(state,month),[state,month]);
 const history=useMemo(()=>monthlyReview(state,month,12),[state,month]);
 const accounts=useMemo(()=>financeReviewTotals(state,review.current.to),[state,review.current.to]);
 const year=Number(month.slice(0,4));
 const monthNumber=Number(month.slice(5,7));
 const lastYearEnd=toISO(new Date(year-1,monthNumber,0));
 const annual=useMemo(()=>({current:reviewPeriod(state,{from:year+"-01-01",to:review.current.to},year+" YTD"),lastYear:reviewPeriod(state,{from:(year-1)+"-01-01",to:lastYearEnd},(year-1)+" YTD")}),[state,year,lastYearEnd,review.current.to]);
 const display=(n:number)=>displayMoney(state,n,true);
 const displayRate=currentRate(state,state.reportingCurrency,state.ui.displayCurrency);
 const chartData=history.map(x=>({month:x.label,revenue:x.revenue/100*displayRate,expenses:x.expenses/100*displayRate,profit:x.profit/100*displayRate,cashIn:x.cashIn/100*displayRate,cashOut:x.cashOut/100*displayRate}));
 const diff=(now:number,old:number)=>{
   const n=pctChange(now,old);
   return n===null?"— (no prior baseline)":(n>0?"+":"")+n.toFixed(1)+"%";
 };
 const saveReport=()=>downloadCSV("ryzova-hq-monthly-financial-review-"+month+".csv",history.map(x=>({
   month:x.label,from:x.from,to:x.to,
   revenue_LKR_minor:x.revenue,expenses_LKR_minor:x.expenses,profit_LKR_minor:x.profit,
   cash_in_LKR_minor:x.cashIn,cash_out_LKR_minor:x.cashOut,net_cash_LKR_minor:x.netCash,
   unpaid_pending_LKR_minor:x.pending,unpaid_overdue_LKR_minor:x.overdue,
   source:"Fictional demo data — not audited"
 })));
 return <section className="mt-7 space-y-4" aria-label="Financial reports">
   <div className="flex flex-wrap items-end justify-between gap-3">
     <div><p className="text-[10px] font-semibold uppercase tracking-[.22em] text-gold">Financial intelligence</p><h2 className="mt-2 text-lg font-semibold">Monthly & yearly comparisons</h2><p className="mt-1 text-xs text-muted-foreground">Straightforward founder reporting — generated from the same demo ledger.</p></div>
     <div className="flex flex-wrap items-center gap-2">
      <input aria-label="Review month" type="month" className={inputClass+" !w-[157px]"} value={month} onChange={e=>setMonth(e.target.value)}/>
      <button onClick={saveReport} className={buttonSecondary}><Download size={14}/> Export 12 months</button>
     </div>
   </div>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
     {([
       ["Recorded revenue",review.current.revenue,review.previous.revenue,review.lastYear.revenue],
       ["Recorded expenses",review.current.expenses,review.previous.expenses,review.lastYear.expenses],
       ["Profit / loss",review.current.profit,review.previous.profit,review.lastYear.profit],
       ["Net cash movement",review.current.netCash,review.previous.netCash,review.lastYear.netCash],
     ] as const).map(([name,now,prev,year])=><Card key={name} className="p-4 sm:p-5">
       <p className="text-[11px] font-medium text-muted-foreground">{name}</p>
       <p className="mt-2 text-xl font-semibold">{display(now)}</p>
       <p className="mt-2 text-[11px] text-muted-foreground">vs previous month <span className="font-medium text-foreground">{diff(now,prev)}</span></p>
       <p className="mt-1 text-[11px] text-muted-foreground">vs same month last year <span className="font-medium text-foreground">{diff(now,year)}</span></p>
     </Card>)}
   </div>
   <Card className="p-5 sm:p-6">
     <CardTitle title="Year-on-year · equal periods" subtitle={year+" Jan–"+month.slice(5,7)+" versus "+(year-1)+" Jan–"+month.slice(5,7)+" (matching month-end cutoffs)"}/>
     <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
       {([
         ["YTD revenue",annual.current.revenue,annual.lastYear.revenue],
         ["YTD expenses",annual.current.expenses,annual.lastYear.expenses],
         ["YTD profit",annual.current.profit,annual.lastYear.profit],
         ["YTD net cash flow",annual.current.netCash,annual.lastYear.netCash],
       ] as const).map(([name,now,prev])=><div className="rounded-xl border border-border/70 bg-background/30 p-3.5" key={name}><p className="text-[11px] text-muted-foreground">{name}</p><p className="mt-2 text-lg font-semibold">{display(now)}</p><p className="mt-2 text-[10px] text-muted-foreground">Previous year: {display(prev)} · Change {diff(now,prev)}</p></div>)}
     </div>
   </Card>
   <div className="grid gap-4 xl:grid-cols-2">
     <Card className="p-5 sm:p-6"><CardTitle title="12-month income statement trend" subtitle={"Revenue, expenses and profit in "+state.ui.displayCurrency+" (sample display FX); includes unpaid records."}/>
       <div className="mt-6 h-[260px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{top:5,right:5,bottom:5,left:-15}}>
         <CartesianGrid vertical={false} strokeOpacity={.12}/><XAxis dataKey="month" tick={{fontSize:10,fill:"var(--muted-foreground)"}} axisLine={false}/><YAxis tick={{fontSize:10,fill:"var(--muted-foreground)"}} axisLine={false} tickFormatter={v=>Number(v).toLocaleString("en-US",{notation:"compact"})}/><Tooltip contentStyle={{background:"#142339",color:"#fff",border:"1px solid #344158",borderRadius:12}} formatter={v=>Number(v??0).toLocaleString("en-US",{style:"currency",currency:state.ui.displayCurrency})}/><Legend wrapperStyle={{fontSize:10}}/><Line type="monotone" dataKey="revenue" name="Revenue" stroke="#D7B677" strokeWidth={2} dot={false}/><Line type="monotone" dataKey="expenses" name="Expenses" stroke="#79A5DA" dot={false}/><Line type="monotone" dataKey="profit" name="Profit" stroke="#76C3A3" dot={false}/>
       </LineChart></ResponsiveContainer></div>
     </Card>
     <Card className="p-5 sm:p-6"><CardTitle title="12-month cash flows" subtitle={"Actual paid movements in "+state.ui.displayCurrency+". Internal transfers net to zero."}/>
       <div className="mt-6 h-[260px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{top:5,right:5,bottom:5,left:-15}}>
         <CartesianGrid vertical={false} strokeOpacity={.12}/><XAxis dataKey="month" tick={{fontSize:10,fill:"var(--muted-foreground)"}} axisLine={false}/><YAxis tick={{fontSize:10,fill:"var(--muted-foreground)"}} axisLine={false} tickFormatter={v=>Number(v).toLocaleString("en-US",{notation:"compact"})}/><Tooltip contentStyle={{background:"#142339",color:"#fff",border:"1px solid #344158",borderRadius:12}} formatter={v=>Number(v??0).toLocaleString("en-US",{style:"currency",currency:state.ui.displayCurrency})}/><Legend wrapperStyle={{fontSize:10}}/><Bar dataKey="cashIn" name="Cash in" fill="#D7B677" radius={[4,4,0,0]}/><Bar dataKey="cashOut" name="Cash out" fill="#79A5DA" radius={[4,4,0,0]}/>
       </BarChart></ResponsiveContainer></div>
     </Card>
   </div>
   <Card className="p-5 sm:p-6">
     <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle title="Cash reconciliation" subtitle={"As of "+review.current.to+" — balances displayed in "+state.ui.displayCurrency} /><span className={"text-xs font-medium "+(accounts.reconciled?"text-positive":"text-negative")}>{accounts.reconciled?"Account and ledger totals agree":"Review required — totals do not agree"}</span></div>
     <div className="mt-5 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
       {accounts.accounts.map(a=><div key={a.id} className="flex items-center justify-between rounded-xl border border-border/60 px-3 py-3 text-xs"><div><p className="font-medium">{a.name}</p><p className="mt-1 text-[10px] text-muted-foreground">{a.type} · {a.currency} · reporting basis {state.reportingCurrency}</p></div><span className="font-semibold">{display(a.balanceMinor)}</span></div>)}
     </div>
     <p className="mt-4 text-xs text-muted-foreground">Account total: <strong className="text-foreground">{display(accounts.fromAccounts)}</strong> · Company ledger total: <strong className="text-foreground">{display(accounts.fromLedger)}</strong>. Historical FX conversions are frozen at save time. This is a demo reconciliation, not a bank statement match.</p>
   </Card>
 </section>;
}
