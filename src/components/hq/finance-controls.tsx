import { useState, type FormEvent } from "react";
import { CalendarClock, CircleDollarSign, Download, Landmark, Plus, Trash2, Upload } from "lucide-react";
import { accountBalance, budgetUsage, currentRate, monthlyEquivalent } from "@/lib/hq/calc";
import { csvToTransactions, CSV_TEMPLATE, downloadCSV } from "@/lib/hq/csv";
import { minorToInput, parseAmountToMinor } from "@/lib/hq/money";
import { todayISO } from "@/lib/hq/dates";
import { hq, newId } from "@/lib/hq/store";
import type { Account, AccountType, Budget, Frequency, HQState, RecurringRule } from "@/lib/hq/types";
import { Card, CardTitle, displayMoney, Empty, FormField, inputClass, buttonPrimary, buttonSecondary } from "./shared";

type Tab = "accounts" | "budgets" | "recurring" | "import";
type AccountDraft = {name:string;type:AccountType;currency:string;opening:string};
type RecurringDraft = {name:string;type:"income"|"expense";amount:string;currency:string;frequency:Frequency;nextDate:string;categoryId:string;businessUnitId:string;accountId:string};
const accountDefaults = (state: HQState):AccountDraft=>({name:"",type:"bank",currency:state.reportingCurrency,opening:"0"});
const recurringDefaults = (state: HQState):RecurringDraft=>({name:"",type:"expense",amount:"",currency:state.reportingCurrency,frequency:"monthly",nextDate:todayISO(),categoryId:"",businessUnitId:state.businessUnits[0]?.id??"",accountId:state.accounts[0]?.id??""});
const safeMinor=(s:string)=>{const x=parseAmountToMinor(s);return x!==null&&Number.isSafeInteger(x)&&x>=0?x:null};
export function FinanceControls({state}:{state:HQState}) {
 const [tab,setTab]=useState<Tab>("accounts");
 const [newAccount,setNewAccount]=useState<AccountDraft|null>(null);
 const [newRecurring,setNewRecurring]=useState<RecurringDraft|null>(null);
 const [budgetCategory,setBudgetCategory]=useState("");
 const [budgetAmount,setBudgetAmount]=useState("");
 const [csv,setCsv]=useState("");
 const [notice,setNotice]=useState("");
 const [confirm,setConfirm]=useState<string|null>(null);
 const [month,setMonth]=useState(todayISO().slice(0,7));
 const budgets=budgetUsage(state,month);
 const importResult=csv?csvToTransactions(state,csv,code=>currentRate(state,code,state.reportingCurrency)):{valid:[],errors:[]};
 const saveAccount=(e:FormEvent)=>{e.preventDefault();if(!newAccount)return;const opening=safeMinor(newAccount.opening);if(!newAccount.name.trim()||opening===null){setNotice("Enter a name and non-negative valid opening balance.");return;}
   const item:Account={id:newId("acc"),name:newAccount.name.trim(),type:newAccount.type,currency:newAccount.currency,openingBalanceMinor:Math.round(opening*currentRate(state,newAccount.currency,state.reportingCurrency))};
   hq.upsert("accounts",item);setNewAccount(null);setNotice("Demo account added. Opening balance is stored in LKR reporting units.");
 };
 const saveBudget=(e:FormEvent)=>{e.preventDefault();const amount=safeMinor(budgetAmount);if(!budgetCategory||amount===null||amount===0){setNotice("Select an expense category and positive monthly amount.");return;}const prev=state.budgets.find(b=>b.categoryId===budgetCategory);
   const item:Budget={id:prev?.id??newId("budget"),categoryId:budgetCategory,monthlyLimitMinor:amount};hq.upsert("budgets",item);setBudgetAmount("");setNotice("Monthly demo budget saved.");
 };
 const saveRecurring=(e:FormEvent)=>{e.preventDefault();if(!newRecurring)return;const amount=safeMinor(newRecurring.amount);if(!newRecurring.name.trim()||!amount||!newRecurring.businessUnitId||!newRecurring.accountId){setNotice("Complete name, amount, business unit and account.");return;}
   const rule:RecurringRule={id:newId("rr"),name:newRecurring.name.trim(),type:newRecurring.type,amountMinor:amount,currency:newRecurring.currency,frequency:newRecurring.frequency,nextDate:newRecurring.nextDate,categoryId:newRecurring.categoryId||undefined,businessUnitId:newRecurring.businessUnitId,accountId:newRecurring.accountId,active:true};
   hq.upsert("recurring",rule);setNewRecurring(null);setNotice("Recurring demo rule saved. No actual payments are created automatically.");
 };
 const importCsv=()=>{if(!importResult.valid.length||importResult.errors.length){setNotice("Resolve CSV validation errors before importing.");return;}hq.importTransactions(importResult.valid);setCsv("");setNotice(`Imported ${importResult.valid.length} fictional/demo records in this browser only.`)};
 const reportMoney=(value:number)=>displayMoney(state,value,true);
 return <div className="mt-5 space-y-5">
  <div className="flex flex-wrap gap-2" role="tablist" aria-label="Finance workspace">{([["accounts","Accounts"],["budgets","Budgets"],["recurring","Recurring"],["import","CSV import"]] as [Tab,string][]).map(([key,label])=><button role="tab" aria-selected={tab===key} key={key} onClick={()=>{setTab(key);setNotice("")}} className={(tab===key?buttonPrimary:buttonSecondary)+" !h-9"}>{label}</button>)}</div>
  {notice&&<p role="status" className="rounded-xl border border-gold/20 bg-gold/[.07] px-4 py-3 text-xs text-foreground">{notice}</p>}
  {tab==="accounts"&&<Card className="p-5 sm:p-6"><CardTitle title="Payment accounts" subtitle="Balances in reporting currency. Transfers never change total company cash." action={<button className={buttonPrimary} onClick={()=>setNewAccount(accountDefaults(state))}><Plus size={14}/> Add account</button>}/>
   <div className="mt-5 grid gap-3 md:grid-cols-2">{state.accounts.map(a=><div key={a.id} className="rounded-2xl border border-border/70 bg-background/45 p-4"><div className="flex justify-between gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-gold/10 text-gold"><Landmark size={17}/></span><span className="text-[11px] uppercase text-muted-foreground">{a.type} · {a.currency}</span></div><h3 className="mt-3 text-sm font-semibold">{a.name}</h3><p className="mt-2 text-2xl font-semibold">{reportMoney(accountBalance(state,a.id))}</p><p className="mt-1 text-[10px] text-muted-foreground">Includes opening balance and all recorded paid transactions</p></div>)}</div>
   {newAccount&&<form onSubmit={saveAccount} className="mt-5 grid gap-3 rounded-xl border border-gold/20 p-4 sm:grid-cols-2">
    <FormField label="Account name"><input className={inputClass} required value={newAccount.name} onChange={e=>setNewAccount({...newAccount,name:e.target.value})}/></FormField>
    <FormField label="Type"><select className={inputClass} value={newAccount.type} onChange={e=>setNewAccount({...newAccount,type:e.target.value as AccountType})}>{(["bank","card","cash","wallet","gateway"] as AccountType[]).map(t=><option key={t}>{t}</option>)}</select></FormField>
    <FormField label="Currency"><select className={inputClass} value={newAccount.currency} onChange={e=>setNewAccount({...newAccount,currency:e.target.value})}>{state.currencies.map(c=><option key={c.code}>{c.code}</option>)}</select></FormField>
    <FormField label="Opening balance"><input className={inputClass} inputMode="decimal" value={newAccount.opening} onChange={e=>setNewAccount({...newAccount,opening:e.target.value})}/></FormField>
    <div className="col-span-full flex justify-end gap-2"><button type="button" className={buttonSecondary} onClick={()=>setNewAccount(null)}>Cancel</button><button className={buttonPrimary} type="submit">Save demo account</button></div>
   </form>}
  </Card>}
  {tab==="budgets"&&<Card className="p-5 sm:p-6"><CardTitle title="Monthly spending budgets" subtitle="Compare recorded expenses with monthly category limits." action={<input className={inputClass+" !w-auto"} type="month" aria-label="Budget month" value={month} onChange={e=>setMonth(e.target.value)}/>}/>
   <div className="mt-5 grid gap-3 md:grid-cols-2">{budgets.map(b=><div className="rounded-xl border border-border/70 p-4" key={b.id}><div className="flex justify-between gap-3 text-xs"><span className="font-medium">{b.name}</span><span className={b.pct>=100?"text-negative":"text-muted-foreground"}>{b.pct.toFixed(0)}%</span></div><div className="mt-3 h-2 rounded-full bg-muted"><div className={`h-full rounded-full ${b.pct>=100?"bg-negative":"bg-gold"}`} style={{width:Math.min(100,Math.max(0,b.pct))+"%"}}/></div><div className="mt-3 flex justify-between text-[11px]"><span>{reportMoney(b.spent)} spent</span><span className="text-muted-foreground">{reportMoney(b.monthlyLimitMinor)} budget</span></div></div>)}{!budgets.length&&<Empty title="No budgets" detail="Set a monthly limit below."/>}</div>
   <form className="mt-5 grid gap-3 rounded-xl border border-border/70 bg-background/40 p-4 sm:grid-cols-[1fr_180px_auto]" onSubmit={saveBudget}><FormField label="Expense category"><select className={inputClass} required value={budgetCategory} onChange={e=>setBudgetCategory(e.target.value)}><option value="">Select category</option>{state.categories.filter(c=>c.kind==="expense").map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></FormField><FormField label="Monthly LKR limit"><input className={inputClass} inputMode="decimal" required value={budgetAmount} onChange={e=>setBudgetAmount(e.target.value)} placeholder="50000.00"/></FormField><button className={buttonPrimary+" self-end"} type="submit">Set budget</button></form>
  </Card>}
  {tab==="recurring"&&<Card className="p-5 sm:p-6"><CardTitle title="Recurring income & expenses" subtitle="Rules used for MRR and cost forecasting; do not automatically charge or post transactions." action={<button className={buttonPrimary} onClick={()=>setNewRecurring(recurringDefaults(state))}><Plus size={14}/> New rule</button>}/>
   <div className="mt-5 space-y-2">{state.recurring.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-3.5"><div><p className="text-xs font-semibold">{r.name}</p><p className="mt-1 text-[11px] text-muted-foreground capitalize">{r.type} · {r.frequency} · next {r.nextDate}</p></div><div className="flex items-center gap-3"><span className="text-sm font-semibold">{reportMoney(monthlyEquivalent(r,currentRate(state,r.currency,state.reportingCurrency)))}/mo</span><label className="flex items-center gap-1.5 text-[10px]"><input type="checkbox" checked={r.active} onChange={e=>hq.upsert("recurring",{...r,active:e.target.checked})}/> Active</label><button aria-label={"Delete "+r.name} onClick={()=>setConfirm(r.id)} className="text-muted-foreground hover:text-negative"><Trash2 size={14}/></button></div></div>)}</div>
   {newRecurring&&<form onSubmit={saveRecurring} className="mt-5 grid gap-3 rounded-xl border border-gold/20 p-4 sm:grid-cols-2">
    <FormField label="Rule name"><input required className={inputClass} value={newRecurring.name} onChange={e=>setNewRecurring({...newRecurring,name:e.target.value})}/></FormField>
    <FormField label="Type"><select className={inputClass} value={newRecurring.type} onChange={e=>setNewRecurring({...newRecurring,type:e.target.value as "income"|"expense",categoryId:""})}><option value="expense">Expense</option><option value="income">Income</option></select></FormField>
    <FormField label="Amount"><input required className={inputClass} inputMode="decimal" value={newRecurring.amount} onChange={e=>setNewRecurring({...newRecurring,amount:e.target.value})}/></FormField>
    <FormField label="Currency"><select className={inputClass} value={newRecurring.currency} onChange={e=>setNewRecurring({...newRecurring,currency:e.target.value})}>{state.currencies.map(c=><option key={c.code}>{c.code}</option>)}</select></FormField>
    <FormField label="Frequency"><select className={inputClass} value={newRecurring.frequency} onChange={e=>setNewRecurring({...newRecurring,frequency:e.target.value as Frequency})}>{(["weekly","monthly","quarterly","yearly"] as Frequency[]).map(f=><option key={f}>{f}</option>)}</select></FormField>
    <FormField label="Next date"><input type="date" required className={inputClass} value={newRecurring.nextDate} onChange={e=>setNewRecurring({...newRecurring,nextDate:e.target.value})}/></FormField>
    <FormField label="Category"><select className={inputClass} value={newRecurring.categoryId} onChange={e=>setNewRecurring({...newRecurring,categoryId:e.target.value})}><option value="">Uncategorised</option>{state.categories.filter(c=>c.kind===newRecurring.type).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></FormField>
    <FormField label="Business unit"><select className={inputClass} value={newRecurring.businessUnitId} onChange={e=>setNewRecurring({...newRecurring,businessUnitId:e.target.value})}>{state.businessUnits.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></FormField>
    <FormField label="Account"><select className={inputClass} value={newRecurring.accountId} onChange={e=>setNewRecurring({...newRecurring,accountId:e.target.value})}>{state.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></FormField>
    <div className="col-span-full flex justify-end gap-2"><button type="button" className={buttonSecondary} onClick={()=>setNewRecurring(null)}>Cancel</button><button className={buttonPrimary} type="submit">Save rule</button></div>
   </form>}
  </Card>}
  {tab==="import"&&<Card className="p-5 sm:p-6"><CardTitle title="CSV transaction import" subtitle="Validate and preview rows before any demo entries are recorded." action={<button className={buttonSecondary} onClick={()=>downloadCSV("ryzova-hq-sample-template.csv",[{date:"2026-10-01",type:"income",description:"Example demo",amount:"120.00",currency:"USD",fx_rate:"299.50",status:"paid",category:"Subscriptions"}])}><Download size={14}/> Template</button>}/>
   <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Provide a CSV file or paste CSV rows. No external uploads are performed; contents are processed in your browser. Do not upload real bank statements until the secured HQ is ready.</p>
   <label className="mt-4 flex w-fit cursor-pointer items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-xs hover:border-gold/40"><Upload size={15}/> Select CSV file<input className="sr-only" type="file" accept=".csv,text/csv" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>1024*1024){setNotice("For safety, the CSV demo importer accepts files up to 1 MB.");return;}setCsv(await f.text());setNotice("");}}/></label>
   <textarea aria-label="CSV text" className={inputClass+" mt-3 !h-32 resize-y py-3 font-mono text-xs"} value={csv} onChange={e=>setCsv(e.target.value)} placeholder={CSV_TEMPLATE}/>
   {csv&&<div className="mt-3 rounded-xl border border-border bg-background/50 p-4 text-xs"><p>{importResult.valid.length} valid rows · {importResult.errors.length} errors</p>{importResult.errors.slice(0,8).map((e,i)=><p className="mt-2 text-negative" key={i}>Line {e.line}: {e.message}</p>)}{importResult.valid.length>0&&<p className="mt-2 text-muted-foreground">Preview: {importResult.valid.slice(0,3).map(t=>t.date+" "+t.description).join(" · ")}</p>}</div>}
   <div className="mt-4 flex justify-end"><button className={buttonPrimary} disabled={!importResult.valid.length||!!importResult.errors.length} onClick={importCsv}>Import validated demo entries</button></div>
  </Card>}
  {confirm&&<div className="fixed inset-0 z-[90] grid place-items-center bg-[#020B18]/80 p-4"><div role="alertdialog" aria-modal="true" aria-labelledby="recurring-delete" className="w-full max-w-sm rounded-xl border border-border bg-card p-6"><h3 id="recurring-delete" className="font-semibold">Delete recurring demo rule?</h3><p className="mt-2 text-xs text-muted-foreground">This removes the rule; previously recorded ledger entries remain unchanged.</p><div className="mt-5 flex justify-end gap-2"><button className={buttonSecondary} onClick={()=>setConfirm(null)}>Cancel</button><button className={buttonPrimary} onClick={()=>{hq.remove("recurring",confirm);setConfirm(null)}}>Delete rule</button></div></div></div>}
 </div>;
}
