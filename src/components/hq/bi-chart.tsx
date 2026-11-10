import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { buildChart } from "@/lib/hq/intelligence";
import type { ChartConfiguration, HQState } from "@/lib/hq/types";
import { formatNumber } from "@/lib/hq/money";
import { Empty } from "./shared";

const COLORS=["#D7B677","#79A5DA","#76C3A3","#C5A4DE","#E2A78A","#B3B9D3","#C9C2A9"];
const moneyFormat=(n:number,code:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency:code,maximumFractionDigits:2}).format(n);
export function BIChart({state,configuration,height=290}:{state:HQState;configuration:ChartConfiguration;height?:number}){
 const data=useMemo(()=>buildChart(state,configuration),[state,configuration]);
 const isCategorical=configuration.dimension!=="time";
 const points=data.points;
 const formatValue=(n:number|null|undefined)=>{
  if(n===null||n===undefined||!Number.isFinite(n))return "Not recorded";
  if(data.unit==="money")return moneyFormat(n,data.currency);
  if(data.unit==="percent")return n.toLocaleString("en-US",{maximumFractionDigits:1})+"%";
  return formatNumber(n);
 };
 const numeric=points.filter(p=>p.value!==null).map(p=>p.value as number);
 if(!numeric.length)return <div className="space-y-2"><Empty title="No recorded values" detail="Try another range, source or filter; missing data is not counted as zero."/><p className="text-center text-[11px] text-muted-foreground">{data.note}</p></div>;
 // Negative slices are not meaningful pie areas: use bars instead.
 const donut=configuration.chartType==="donut"&&points.every(p=>(p.value??0)>=0);
 const graphStyle={background:"#142339",border:"1px solid #344158",borderRadius:12,color:"#fff"};
 const chartData=points.map(p=>({name:p.label,value:p.value}));
 const axis=<><CartesianGrid vertical={false} strokeOpacity={.1}/><XAxis dataKey="name" angle={isCategorical?-18:0} height={isCategorical?55:36} interval={0} tick={{fontSize:10,fill:"var(--muted-foreground)"}} axisLine={false} tickLine={false}/><YAxis width={66} tick={{fontSize:10,fill:"var(--muted-foreground)"}} axisLine={false} tickLine={false} tickFormatter={v=>Number(v).toLocaleString("en-US",{notation:"compact",maximumFractionDigits:1})}/><Tooltip contentStyle={graphStyle} formatter={v=>formatValue(Number(v))}/></>;
 return <div className="space-y-3">
  <div style={{height}} className="min-w-0">
   <ResponsiveContainer width="100%" height="100%">
    {donut?<PieChart><Tooltip contentStyle={graphStyle} formatter={v=>formatValue(Number(v))}/><Legend wrapperStyle={{fontSize:11}}/><Pie data={chartData.filter(p=>p.value!==null&&p.value>0)} nameKey="name" dataKey="value" innerRadius="48%" outerRadius="70%" paddingAngle={3} stroke="none">
     {chartData.filter(p=>p.value!==null&&p.value>0).map((p,i)=><Cell key={p.name} fill={COLORS[i%COLORS.length]}/>)}
    </Pie></PieChart>:
    configuration.chartType==="bar"||configuration.chartType==="stacked"||configuration.chartType==="donut"?
     <BarChart data={chartData} margin={{top:8,right:5,left:4,bottom:8}}>{axis}<Bar dataKey="value" name={configuration.name} fill={COLORS[0]} radius={[5,5,0,0]} maxBarSize={60}/></BarChart>:
    configuration.chartType==="area"?
     <AreaChart data={chartData} margin={{top:8,right:5,left:4,bottom:8}}>{axis}<Area dataKey="value" name={configuration.name} type="monotone" stroke={COLORS[0]} fill={COLORS[0]} fillOpacity={.14} strokeWidth={2.4} connectNulls={false}/></AreaChart>:
     <LineChart data={chartData} margin={{top:8,right:5,left:4,bottom:8}}>{axis}<Line dataKey="value" name={configuration.name} type="monotone" stroke={COLORS[0]} strokeWidth={2.4} dot={chartData.length<20} connectNulls={false}/></LineChart>}
   </ResponsiveContainer>
  </div>
  <p className="text-[11px] leading-relaxed text-muted-foreground">{data.note}{configuration.chartType==="donut"&&!donut?" Negative categories are displayed as bars instead of pie slices.":""}</p>
  {configuration.dimension!=="time"&&<div className="max-h-44 overflow-auto rounded-xl border border-border/60">
    <table className="w-full text-xs"><thead className="bg-background/40 text-[10px] text-muted-foreground"><tr><th className="px-3 py-2 text-left">Segment</th><th className="px-3 py-2 text-right">Value</th></tr></thead>
     <tbody className="divide-y divide-border/50">{points.map(p=><tr key={p.key}><td className="px-3 py-2">{p.label}</td><td className="px-3 py-2 text-right font-medium">{formatValue(p.value)}</td></tr>)}</tbody>
    </table>
   </div>}
 </div>;
}
