import { useEffect, useState, type ReactNode } from "react";
import { Activity, ArrowRight, Bell, BookOpenText, Boxes, BriefcaseBusiness, ChartNoAxesCombined, ChevronDown, CircleHelp, Gem, History, LayoutDashboard, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings2, ShieldAlert, Sun, UsersRound, WalletCards, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { currentRate } from "@/lib/hq/calc";
import { useHQ, hq, hydrateFromStorage } from "@/lib/hq/store";
import { alerts } from "@/lib/hq/calc";
import { RANGE_LABELS, resolveRange } from "@/lib/hq/dates";
import type { DateRangePreset } from "@/lib/hq/types";
import { Overview } from "./overview";
import { Finance } from "./finance";
import { DailySheet } from "./daily-sheet";
import { Products } from "./products";
import { OtherSection, type OtherPage } from "./other";
import { buttonPrimary, buttonSecondary, inputClass } from "./shared";

type Section = "overview" | "daily-sheet" | "finance" | "products" | OtherPage;
const sections: { section: Section; label: string; icon: LucideIcon; group: "main" | "insights" | "system"; hint: string }[] = [
 {section:"overview",label:"Home",icon:LayoutDashboard,group:"main",hint:"Founder command center overview"},
 {section:"products",label:"Project Center",icon:Boxes,group:"main",hint:"Products, portfolio & launches"},
 {section:"daily-sheet",label:"Daily Sheet",icon:WalletCards,group:"main",hint:"Record income and expenses"},
 {section:"finance",label:"Finance",icon:WalletCards,group:"insights",hint:"Advanced ledger, revenue, costs & cash"},
 {section:"studio",label:"Studio",icon:BriefcaseBusiness,group:"insights",hint:"Client project work"},
 {section:"analytics",label:"Analytics",icon:ChartNoAxesCombined,group:"insights",hint:"Performance by division"},
 {section:"growth",label:"Users & Growth",icon:UsersRound,group:"insights",hint:"Manual user metrics"},
 {section:"valuations",label:"Valuations",icon:Gem,group:"insights",hint:"Scenario estimates"},
 {section:"operations",label:"Operations",icon:Activity,group:"insights",hint:"Tasks and milestones"},
 {section:"reports",label:"Reports",icon:BookOpenText,group:"system",hint:"Monthly reviews and exports"},
 {section:"activity",label:"Activity",icon:History,group:"system",hint:"Local change history"},
 {section:"settings",label:"Settings",icon:Settings2,group:"system",hint:"Preferences & demo data"},
];
const valid = new Set<Section>(sections.map(x=>x.section));
export const resolveSection = (raw:string):Section => { const alias = raw === "project-center" ? "products" : raw === "home" ? "overview" : raw; return valid.has(alias as Section) ? alias as Section : "overview"; };
const readHash = ():Section => { if(typeof window==="undefined")return "overview";try{return resolveSection(decodeURIComponent(window.location.hash.replace(/^#/,"")));}catch{return "overview";} };
const dateOptions:DateRangePreset[]=["7d","30d","90d","ytd","12m","all"];

export default function HQApp({privateMode=false}:{privateMode?:boolean}={}) {
 const state=useHQ();
 const [view,setView]=useState<Section>("overview");
 const [menu,setMenu]=useState(false);
 const [quickMenu,setQuickMenu]=useState(false);
 const [query,setQuery]=useState("");
 const [searchOpen,setSearchOpen]=useState(false);
 
 const [focusProduct,setFocusProduct]=useState<string|null>(null);

 useEffect(()=>{if(!privateMode)hydrateFromStorage();const onHash=()=>setView(readHash());onHash();window.addEventListener("hashchange",onHash);return()=>window.removeEventListener("hashchange",onHash)},[]);
 useEffect(()=>{document.documentElement.classList.toggle("dark",state.ui.theme==="dark")},[state.ui.theme]);
 useEffect(()=>{document.title=`${sections.find(s=>s.section===view)?.label??"Overview"} · Ryzova HQ (${privateMode?"Private candidate":"Demo"})`},[view]);

 const go=(page:string)=>{
   const next=resolveSection(page);
   setView(next);setMenu(false);setQuickMenu(false);setSearchOpen(false);
   if(typeof window!=="undefined"&&window.location.hash!==`#${next}`)window.location.hash=next;
 };
 const addTransaction=()=>go("daily-sheet");
 const notices=alerts(state).length;
 const matches=sections.filter(x=>[x.label,x.hint].join(" ").toLowerCase().includes(query.toLowerCase()));
 const productMatches=state.products.filter(x=>x.name.toLowerCase().includes(query.toLowerCase())).slice(0,4);
 const nav=(group:"main"|"insights"|"system")=>sections.filter(x=>x.group===group).map(({section,label,icon:Icon})=>
   <button key={section} aria-label={label} title={state.ui.sidebarCollapsed?label:undefined} aria-current={view===section?"page":undefined} onClick={()=>go(section)} className={`group flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[12px] font-medium transition ${view===section?"border border-gold/20 bg-gold/[.12] text-gold shadow-[inset_3px_0_0_#D7B677]":"border border-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground"}`}>
     <Icon size={17} className="shrink-0" aria-hidden/>
     {!state.ui.sidebarCollapsed&&<span className="truncate">{label}</span>}
     {view===section&&!state.ui.sidebarCollapsed&&<span className="ml-auto h-1.5 w-1.5 rounded-full bg-gold"/>}
   </button>);
 const mobileNav=()=>sections.map(({section,label,icon:Icon})=><button key={section} aria-current={view===section?"page":undefined} onClick={()=>go(section)} className={`flex h-11 w-full items-center gap-3 rounded-xl px-4 text-xs transition ${view===section?"bg-gold/[.13] text-gold":"text-muted-foreground hover:bg-accent"}`}><Icon size={18}/>{label}</button>);
 const label=sections.find(x=>x.section===view)?.label??"Overview";
 return <div className="min-h-screen bg-background text-foreground">
   {/* Desktop navigation */}
   <aside className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-sidebar-border bg-sidebar/95 backdrop-blur-xl transition-[width] duration-200 lg:flex ${state.ui.sidebarCollapsed?"w-[86px]":"w-[248px]"}`}>
     <div className={`flex h-[85px] items-center border-b border-sidebar-border px-5 ${state.ui.sidebarCollapsed?"justify-center":"gap-3"}`}>
       <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#D7B677]/40 bg-[#D7B677]/10 font-display text-[32px] leading-none text-gold">R</span>
       {!state.ui.sidebarCollapsed&&<div><p className="text-[14px] font-semibold tracking-[.19em]">RYZOVA</p><p className="mt-0.5 text-[10px] tracking-[.31em] text-gold">HEADQUARTERS</p></div>}
     </div>
     <div className="flex-1 space-y-6 overflow-y-auto px-3 py-6">
       <div>{!state.ui.sidebarCollapsed&&<p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.22em] text-muted-foreground/70">Daily workspace</p>}{nav("main")}</div>
       <div>{!state.ui.sidebarCollapsed&&<p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.22em] text-muted-foreground/70">Advanced workspace</p>}{nav("insights")}</div>
       <div>{!state.ui.sidebarCollapsed&&<p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.22em] text-muted-foreground/70">System</p>}{nav("system")}</div>
     </div>
     <div className="space-y-3 border-t border-sidebar-border p-3">
       {!state.ui.sidebarCollapsed&&<div className="rounded-xl border border-gold/20 bg-gold/[.07] p-3"><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-gold">{privateMode?"Private candidate":"Demo environment"}</p><p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{privateMode?"Changes require server confirmation. Test records only.":"Fictional records. No secure login or real backend connected."}</p></div>}
       <button onClick={()=>hq.setUI({sidebarCollapsed:!state.ui.sidebarCollapsed})} aria-label={state.ui.sidebarCollapsed?"Expand sidebar":"Collapse sidebar"} className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-xs text-muted-foreground hover:bg-accent hover:text-foreground">{state.ui.sidebarCollapsed?<PanelLeftOpen size={16}/>:<><PanelLeftClose size={15}/> Collapse sidebar</>}</button>
       <div className={`flex items-center gap-3 rounded-xl bg-background/40 p-2.5 ${state.ui.sidebarCollapsed?"justify-center":""}`}>
         <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-gold/30 bg-gold/10 text-xs font-semibold text-gold">HQ</div>
         {!state.ui.sidebarCollapsed&&<div className="min-w-0"><p className="truncate text-xs font-semibold">Founder workspace</p><p className="text-[10px] text-muted-foreground">{privateMode?"Authenticated workspace":"Local prototype · Owner UI"}</p></div>}
       </div>
     </div>
   </aside>

   {menu&&<div className="fixed inset-0 z-[60] bg-[#020B18]/80 lg:hidden" onClick={()=>setMenu(false)}><div className="h-full w-[295px] max-w-[85vw] overflow-y-auto border-r border-border bg-sidebar p-4" onClick={e=>e.stopPropagation()}><div className="mb-5 flex items-center justify-between"><span className="font-semibold tracking-widest text-gold">RYZOVA HQ</span><button aria-label="Close menu" onClick={()=>setMenu(false)}><X size={20}/></button></div><div className="space-y-1">{mobileNav()}</div><p className="mt-7 rounded-xl bg-gold/10 p-3 text-xs text-muted-foreground">{privateMode?"Private candidate · test records only":"Demo only · No production access controls"}</p></div></div>}

   <div className={`min-w-0 transition-[margin] duration-200 ${state.ui.sidebarCollapsed?"lg:ml-[86px]":"lg:ml-[248px]"}`}>
     <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-2xl">
       <div className="flex min-h-[72px] flex-wrap items-center gap-3 px-4 py-3 sm:px-7">
         <button className="rounded-xl border border-border bg-card p-2.5 lg:hidden" aria-label="Open navigation" onClick={()=>setMenu(true)}><Menu size={18}/></button>
         <div className="hidden min-w-[140px] sm:block"><p className="text-[10px] font-medium uppercase tracking-[.2em] text-muted-foreground">Ryzova / HQ</p><p className="mt-1 text-sm font-semibold">{label}</p></div>
         <div className="relative flex min-w-[130px] flex-1 items-center xl:max-w-[360px]">
           <Search className="absolute left-3.5 z-10 text-muted-foreground" size={16}/>
           <input value={query} onChange={e=>{setQuery(e.target.value);setSearchOpen(true)}} onFocus={()=>setSearchOpen(true)} onKeyDown={e=>{if(e.key==="Escape"){setSearchOpen(false);setQuery("")}if(e.key==="Enter"&&query.trim()){if(matches.length)go(matches[0]!.section);else if(productMatches.length){setFocusProduct(productMatches[0]!.id);go("products")}}}} placeholder="Search workspace..." aria-label="Search workspace" className="h-10 w-full rounded-xl border border-border/80 bg-card/60 pl-10 pr-3 text-xs outline-none transition focus:border-gold/45"/>
           {searchOpen&&query.trim()&&<div className="absolute left-0 right-0 top-12 z-50 max-h-72 overflow-auto rounded-xl border border-border bg-card p-2 shadow-2xl">
             {matches.map(s=><button key={s.section} onClick={()=>{go(s.section);setQuery("")}} className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-xs hover:bg-accent"><span>{s.label}</span><ArrowRight size={13}/></button>)}
             {productMatches.map(p=><button key={p.id} onClick={()=>{setFocusProduct(p.id);go("products");setQuery("")}} className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-xs hover:bg-accent"><span>{p.name}</span><span className="text-[10px] text-muted-foreground">Product</span></button>)}
             {!matches.length&&!productMatches.length&&<p className="p-3 text-xs text-muted-foreground">No matching workspace page or product.</p>}
           </div>}
         </div>
         <div className="ml-auto flex items-center gap-2">
           <select aria-label="Date range" className="hidden h-10 max-w-[145px] rounded-xl border border-border bg-card px-3 text-[11px] text-foreground outline-none md:block" value={state.ui.dateRange.preset==="custom"?"30d":state.ui.dateRange.preset} onChange={e=>hq.setUI({dateRange:resolveRange(e.target.value as DateRangePreset)})}>{dateOptions.map(p=><option key={p} value={p}>{RANGE_LABELS[p]}</option>)}</select>
           <select aria-label="Display currency" className="h-10 rounded-xl border border-border bg-card px-2 text-[11px] font-semibold outline-none sm:px-3" value={state.ui.displayCurrency} onChange={e=>hq.setUI({displayCurrency:e.target.value})}>{state.currencies.map(c=><option key={c.code} value={c.code} disabled={!Number.isFinite(currentRate(state,state.reportingCurrency,c.code))}>{c.code}</option>)}</select>
           <button title={state.ui.theme==="dark"?"Switch to light theme":"Switch to dark theme"} aria-label="Toggle theme" className="grid h-10 w-10 place-items-center rounded-xl border border-border bg-card text-muted-foreground hover:text-gold" onClick={()=>hq.setUI({theme:state.ui.theme==="dark"?"light":"dark"})}>{state.ui.theme==="dark"?<Sun size={17}/>:<Moon size={17}/>}</button>
           <button title={`${notices} active alerts`} aria-label={`${notices} alerts, open overview`} onClick={()=>go("overview")} className="relative hidden h-10 w-10 place-items-center rounded-xl border border-border bg-card text-muted-foreground hover:text-gold sm:grid"><Bell size={17}/>{notices>0&&<span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-gold"/>}</button>
           <div className="relative">
             <button onClick={()=>setQuickMenu(v=>!v)} aria-expanded={quickMenu} className={buttonPrimary+" !h-10 !px-3 sm:!px-4"}><Plus size={17}/><span className="hidden sm:inline">Quick add</span><ChevronDown size={13} className="hidden sm:inline"/></button>
             {quickMenu&&<div className="absolute right-0 top-12 z-50 w-52 rounded-xl border border-border bg-card p-2 shadow-2xl"><button onClick={addTransaction} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-accent"><WalletCards size={15} className="text-gold"/> Daily income / expense</button><button onClick={()=>go("products")} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-accent"><Boxes size={15} className="text-gold"/> Project Center</button><button onClick={()=>go("operations")} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-accent"><Activity size={15} className="text-gold"/> Founder tasks</button></div>}
           </div>
         </div>
       </div>
       <div className="flex items-center gap-2 border-t border-gold/15 bg-gold/[.045] px-4 py-1.5 text-[10px] text-muted-foreground sm:px-7"><ShieldAlert size={12} className="shrink-0 text-gold"/><strong className="text-gold">{privateMode?"PRIVATE CANDIDATE":"DEMO / PROTOTYPE"}</strong><span>{privateMode?"Do not enter real financial details until live qualification. Save workspace to confirm edits.":"Fictional data stored in this browser. Do not use real financial details; authentication is not connected."}</span></div>
     </header>
     <main className="mx-auto min-h-[calc(100vh-170px)] w-full max-w-[1620px] px-4 py-6 pb-14 sm:px-7 sm:py-8">
       {view==="overview"?<Overview state={state} go={go} addTransaction={addTransaction}/>
        :view==="finance"?<Finance state={state} quickAdd={0} closeQuickAdd={()=>{}}/>
        :view==="daily-sheet"?<DailySheet state={state} go={go}/>
        :view==="products"?<Products state={state} focusProductId={focusProduct}/>
        :<OtherSection page={view} state={state} go={go}/>}
     </main>
     <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-5 py-4 text-[10px] text-muted-foreground sm:px-7"><span>RYZOVA HQ © 2026 · Ideas deserve a chance.</span><span>{privateMode?"Authenticated backend candidate":"Private founder console concept · No backend connected"}</span></footer>
   </div>
 </div>;
}
