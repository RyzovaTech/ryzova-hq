import { Activity, ArrowRight, Bell, Boxes, CalendarClock, CircleDollarSign, CreditCard, HandCoins, Layers, TrendingUp, Users, Wallet } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { HQState } from "@/lib/hq/types";
import { activeUsers, alerts, byBusinessUnit, cashBalance, currentRate, expensesByCategory, latestValuation, mrr, pnl, productCounts, revenueByProduct, timeSeries } from "@/lib/hq/calc";
import { previousRange, suggestGrouping, fmtDate } from "@/lib/hq/dates";
import { pctChange } from "@/lib/hq/money";
import { Card, CardTitle, displayMoney, Empty, MetricCard, Status, buttonSecondary } from "./shared";
import { BIChart } from "./bi-chart";
import { founderDailyBrief } from "@/lib/hq/founder-ops";

const palette = ["#D7B677", "#79A5DA", "#7DB5A2", "#D88A85", "#AA95D3", "#8B9BAC"];
const moneyTick = (v: number) => v >= 1000000 ? (v / 1000000).toFixed(1) + "m" : v >= 1000 ? Math.round(v / 1000) + "k" : String(Math.round(v));

export function Overview({ state, go, addTransaction }: { state: HQState; go: (page: string) => void; addTransaction: () => void }) {
  const range = state.ui.dateRange;
  const inPeriod = state.transactions.filter(t => t.date >= range.from && t.date <= range.to);
  const before = state.transactions.filter(t => t.date >= previousRange(range).from && t.date <= previousRange(range).to);
  const total = pnl(inPeriod);
  const previous = pnl(before);
  const counts = productCounts(state);
  const val = latestValuation(state, "company");
  const notices = alerts(state);
  const units = byBusinessUnit(state, range);
  const leaders = revenueByProduct(state, range).slice(0, 5);
  const expenses = expensesByCategory(state, range).slice(0, 5);
  const factor = currentRate(state,state.reportingCurrency,state.ui.displayCurrency);
  const data = timeSeries(state.transactions, range, suggestGrouping(range)).map(x => ({ ...x, revenue: x.revenue * factor / 100, expenses: x.expenses * factor / 100, profit: x.profit * factor / 100 }));
  const active = activeUsers(state);
  const founderBrief = founderDailyBrief(state);
  const visible = (id: string) => state.ui.widgets.find(w => w.id === id)?.visible !== false;
  const recent = [...state.transactions].sort((a,b) => b.date.localeCompare(a.date)).slice(0, 5);
  const upcoming = [...state.milestones].filter(x => x.status !== "done").sort((a,b) => a.date.localeCompare(b.date)).slice(0,4);
  const sumLeaders = leaders.reduce((x,y)=>x+y.value,0) || 1;

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[28px] border border-gold/15 bg-gradient-to-r from-[#18243A] via-[#142239] to-[#0E2134] px-6 py-7 text-white sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-14 -top-24 h-72 w-72 rounded-full border border-gold/10 bg-gold/[.07] blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-10 h-36 w-80 rounded-full bg-[#467CB4]/10 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.28em] text-[#D7B677]">Command center / Overview</p>
            <h1 className="mt-3 font-display text-[38px] leading-tight tracking-tight sm:text-[49px]">Your company, at a glance.</h1>
            <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-[#ACBBD2]">The operating pulse of Ryzova. Make clearer decisions across every product, project and business unit.</p>
          </div>
          <button onClick={addTransaction} className="inline-flex items-center gap-2 rounded-xl border border-[#D7B677]/40 bg-[#D7B677] px-4 py-3 text-xs font-semibold text-[#162033] transition hover:brightness-110">
            <CircleDollarSign size={16}/> Record transaction <ArrowRight size={14}/>
          </button>
        </div>
      </div>
      {visible("kpis") && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Revenue" value={displayMoney(state,total.revenue,true)} icon={TrendingUp} delta={pctChange(total.revenue,previous.revenue)} hint="vs previous period" accent/>
        <MetricCard label="Expenses" value={displayMoney(state,total.expenses,true)} icon={CreditCard} delta={pctChange(total.expenses,previous.expenses)} hint="vs previous period"/>
        <MetricCard label="Net profit · estimated" value={displayMoney(state,total.profit,true)} icon={Wallet} delta={pctChange(total.profit,previous.profit)} hint="income less recorded expenses"/>
        <MetricCard label="Cash balance" value={displayMoney(state,cashBalance(state),true)} icon={HandCoins} hint="all-time demo account balances"/>
        <MetricCard label="Recurring revenue" value={displayMoney(state,mrr(state),true)} icon={Activity} hint="monthly equivalent · sample rules"/>
        <MetricCard label="Company valuation" value={val ? displayMoney(state,val.reportingAmountMinor,true) : "Not recorded"} icon={CircleDollarSign} hint="manual / scenario estimate"/>
        <MetricCard label="Products" value={String(counts.total)} icon={Boxes} hint={`${counts.live} live · ${counts.inDevelopment} in build`}/>
        <MetricCard label="Monthly active users" value={active.toLocaleString("en-US")} icon={Users} hint="sum of product MAU · may overlap"/>
      </div>}
      <Card className="p-5 sm:p-6">
        <CardTitle title="Founder's daily briefing" subtitle="In-app reminders and deadlines from local demo records; no background monitoring."
          action={<button className="text-xs text-gold hover:underline" onClick={()=>go("operations")}>Open Founder Desk <ArrowRight size={13} className="inline"/></button>}/>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([
           ["Open tasks",founderBrief.openTasks],
           ["Overdue",founderBrief.overdueTasks],
           ["Due reminders",founderBrief.reminders.length],
           ["Needs attention",founderBrief.signals.filter(x=>x.severity==="urgent").length],
          ] as const).map(([title,value])=><div key={title} className="rounded-xl border border-border/60 bg-background/40 p-3.5"><p className="text-[11px] text-muted-foreground">{title}</p><p className="mt-2 text-xl font-semibold">{value}</p></div>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">{founderBrief.reminders.slice(0,3).map(r=><button key={r.id} onClick={()=>go("operations")} className="rounded-full border border-gold/20 bg-gold/5 px-3 py-1.5 text-[10px] text-gold">{r.title}</button>)}</div>
      </Card>
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)]">
        {visible("primary_chart") && <Card className="min-w-0 p-5 sm:p-6">
          <CardTitle title="Financial performance" subtitle="Revenue, expenses and profit from the same transaction ledger" action={<span className="rounded-full border border-border px-3 py-1 text-[10px] text-muted-foreground">{state.ui.displayCurrency} · Sample rates</span>}/>
          <div className="mt-6 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{top:8,right:8,left:-17,bottom:0}}>
                <defs>
                  <linearGradient id="hqRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#D7B677" stopOpacity={.23}/><stop offset="95%" stopColor="#D7B677" stopOpacity={0}/></linearGradient>
                  <linearGradient id="hqExp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#79A5DA" stopOpacity={.18}/><stop offset="95%" stopColor="#79A5DA" stopOpacity={0}/></linearGradient>
                </defs>
                <CartesianGrid stroke="currentColor" strokeOpacity={.085} vertical={false} />
                <XAxis dataKey="label" tick={{fontSize:10,fill:"var(--muted-foreground)"}} tickLine={false} axisLine={false} minTickGap={25}/>
                <YAxis tickFormatter={moneyTick} tick={{fontSize:10,fill:"var(--muted-foreground)"}} tickLine={false} axisLine={false} width={48}/>
                <Tooltip formatter={(value)=>Number(value ?? 0).toLocaleString("en-US",{maximumFractionDigits:0})+" "+state.ui.displayCurrency} contentStyle={{backgroundColor:"#16243a",color:"#f4f6fa",border:"1px solid #30415a",borderRadius:14,fontSize:12}}/>
                <Area type="monotone" dataKey="revenue" stroke="#D7B677" strokeWidth={2.5} fill="url(#hqRev)" dot={false}/>
                <Area type="monotone" dataKey="expenses" stroke="#79A5DA" strokeWidth={2} fill="url(#hqExp)" dot={false}/>
                <Area type="monotone" dataKey="profit" stroke="#7DB5A2" strokeWidth={1.7} fill="none" strokeDasharray="5 5" dot={false}/>
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-5 text-[11px] text-muted-foreground">{[["Revenue","#D7B677"],["Expenses","#79A5DA"],["Profit","#7DB5A2"]].map(([name,color])=><span className="flex items-center gap-2" key={name}><span className="h-2 w-2 rounded-full" style={{backgroundColor:color}}/>{name}</span>)}</div>
        </Card>}
        {visible("alerts") && <Card className="p-5 sm:p-6">
          <CardTitle title="Founder attention" subtitle="What needs a decision or follow-up" action={<Bell size={17} className="text-gold" />}/>
          <div className="mt-5 space-y-2.5">{notices.length ? notices.slice(0,5).map(n => <button onClick={()=>go(n.to?.replace("/","") || "operations")} key={n.id} className="flex w-full gap-3 rounded-xl border border-border/60 bg-background/40 p-3.5 text-left transition hover:border-gold/30"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.tone==="negative"?"bg-negative":n.tone==="warning"?"bg-gold":"bg-sky"}`}/><span className="min-w-0"><span className="block text-xs font-medium">{n.title}</span><span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">{n.detail}</span></span></button>) : <Empty title="All clear" detail="No issues flagged by the demo data."/>}</div>
        </Card>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {visible("revenue_by_product") && <Card className="p-5 sm:p-6">
          <CardTitle title="Revenue mix" subtitle="Product and Studio revenue · selected range" action={<Layers size={17} className="text-gold"/>}/>
          <div className="mt-5 flex items-center gap-3">
            <div className="h-[168px] w-[155px] shrink-0">
              <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={leaders} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={4} stroke="none">{leaders.map((x,i)=><Cell key={x.id} fill={palette[i%palette.length]}/>)}</Pie><Tooltip formatter={(v)=>displayMoney(state,Number(v??0))}/></PieChart></ResponsiveContainer>
            </div>
            <div className="min-w-0 flex-1 space-y-3">{leaders.map((s,i)=><div key={s.id}><div className="flex items-center justify-between gap-2 text-[11px]"><span className="truncate"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{backgroundColor:palette[i]}}/>{s.name}</span><span className="font-medium">{Math.round(s.value/sumLeaders*100)}%</span></div><p className="mt-1 pl-4 text-[10px] text-muted-foreground">{displayMoney(state,s.value,true)}</p></div>)}</div>
          </div>
        </Card>}
        {visible("business_units") && <Card className="p-5 sm:p-6"><CardTitle title="Business units" subtitle="Contribution by division · shared costs remain separate"/><div className="mt-5 space-y-3">{units.map(unit=><div key={unit.id} className="flex items-center justify-between gap-3 rounded-xl bg-background/50 p-3.5"><div className="min-w-0"><p className="truncate text-xs font-medium">{unit.name}</p><p className="mt-1 text-[10px] text-muted-foreground">{displayMoney(state,unit.revenue,true)} revenue</p></div><p className={`whitespace-nowrap text-xs font-semibold ${unit.profit<0?"text-negative":"text-positive"}`}>{displayMoney(state,unit.profit,true)}</p></div>)}</div></Card>}
        {visible("expenses_by_category") && <Card className="p-5 sm:p-6"><CardTitle title="Expense breakdown" subtitle="Top categories by recorded cost"/><div className="mt-6 space-y-4">{expenses.map((e,i)=>{const max=expenses[0]?.value||1;return <div key={e.id}><div className="mb-2 flex items-center justify-between gap-2 text-[11px]"><span className="truncate text-muted-foreground">{e.name}</span><span className="font-medium">{displayMoney(state,e.value,true)}</span></div><div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full" style={{width:(e.value/max*100)+"%",background:palette[i]}}/></div></div>})}</div></Card>}
        {visible("product_status") && <Card className="p-5 sm:p-6"><CardTitle title="Product portfolio" subtitle="Build, beta and launch stages" action={<button onClick={()=>go("products")} className="text-xs text-gold hover:underline">Explore <ArrowRight size={12} className="inline"/></button>}/><div className="mt-5 space-y-3">{state.products.slice(0,5).map(p=><div className="flex items-center justify-between gap-3" key={p.id}><span className="min-w-0 truncate text-xs">{p.name}</span><Status value={p.status}/></div>)}</div></Card>}
        {visible("milestones") && <Card className="p-5 sm:p-6"><CardTitle title="Upcoming milestones" subtitle="Key dates across Ryzova" action={<CalendarClock size={17} className="text-gold"/>}/><div className="mt-5 space-y-3">{upcoming.map(m=><div className="flex justify-between gap-3 text-xs" key={m.id}><span className="truncate">{m.title}</span><span className="whitespace-nowrap text-muted-foreground">{fmtDate(m.date,"d MMM")}</span></div>)}{!upcoming.length&&<Empty title="No upcoming milestones" detail="Add milestones in Operations later."/>}</div></Card>}
        {visible("transactions") && <Card className="p-5 sm:p-6"><CardTitle title="Recent entries" subtitle="Latest recorded transactions" action={<button onClick={()=>go("finance")} className="text-xs text-gold hover:underline">All entries <ArrowRight size={12} className="inline"/></button>}/><div className="mt-4 divide-y divide-border/60">{recent.map(t=><div className="flex items-center justify-between gap-3 py-3" key={t.id}><div className="min-w-0"><p className="truncate text-xs font-medium">{t.description}</p><p className="mt-1 text-[10px] text-muted-foreground">{fmtDate(t.date)} · {t.type.replaceAll("_"," ")}</p></div><p className={`whitespace-nowrap text-xs font-semibold ${t.type==="income"?"text-positive":t.type==="expense"?"text-negative":""}`}>{displayMoney(state,t.reportingAmountMinor,true)}</p></div>)}</div></Card>}
      </div>
      {state.charts.some(c=>c.onDashboard)&&<section className="space-y-3">
       <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-[.22em] text-gold">Founder charts</p><h2 className="mt-1 text-lg font-semibold">Pinned business insights</h2></div><button className="text-xs text-gold hover:underline" onClick={()=>go("analytics")}>Manage charts <ArrowRight size={13} className="inline"/></button></div>
       <div className="grid gap-4 lg:grid-cols-2">
        {state.charts.filter(c=>c.onDashboard).slice(0,8).map(c=><Card key={c.id} className="min-w-0 p-5"><CardTitle title={c.name} subtitle={c.dimension.replaceAll("_"," ")+" · "+(c.source==="recurring"?"current forecast":c.dateRange)+" · "+c.metric.replaceAll("_"," ")}/><div className="mt-4"><BIChart state={state} configuration={c} height={230}/></div></Card>)}
       </div>
       {state.charts.filter(c=>c.onDashboard).length>8&&<p className="text-[11px] text-muted-foreground">Showing first 8 pinned charts; manage the rest in Analytics.</p>}
      </section>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/40 px-5 py-4 text-[11px] text-muted-foreground"><span>DEMO DATA ONLY · Not connected to live payments, analytics or private accounts.</span><button onClick={()=>go("finance")} className={buttonSecondary+" !h-8 !text-[11px]"}>Manage records <ArrowRight size={12}/></button></div>
    </div>
  );
}

