/**
 * Phase 2 finance review helpers. Demo-only financial analysis (not an audited
 * accounting system). All calculations use the saved historical reporting amount.
 */
import { addMonths, format, startOfMonth, subMonths } from "date-fns";
import { cashBalance, cashEffect, pnl } from "./calc";
import { parse, toISO } from "./dates";
import type { HQState, Transaction } from "./types";

export type SummaryRange = {from:string;to:string};
export interface ReviewPeriod {
  from: string; to: string; label:string;
  revenue:number; expenses:number; profit:number;
  cashIn:number; cashOut:number; netCash:number;
  pending:number; overdue:number;
}
export interface ReviewComparison {
  current: ReviewPeriod;
  previous: ReviewPeriod;
  lastYear: ReviewPeriod;
}

const paid = (tx:Transaction)=>tx.status==="paid" && tx.type!=="transfer";
const ledger = (state:HQState, r:SummaryRange)=>state.transactions.filter(t=>t.date>=r.from&&t.date<=r.to&&t.status!=="cancelled");
const netCash = (rows:Transaction[])=>rows.reduce((a,t)=>a+cashEffect(t),0);

/** Cash flow is a movement, not profit. Transfers between owned accounts net to zero. */
export function reviewPeriod(state:HQState, range:SummaryRange, label:string):ReviewPeriod {
  const rows=ledger(state,range);
  const figures=pnl(rows);
  const flows=rows.filter(paid).map(cashEffect);
  return {
    ...range,label,
    revenue:figures.revenue,expenses:figures.expenses,profit:figures.profit,
    cashIn:flows.filter(n=>n>0).reduce((a,n)=>a+n,0),
    cashOut:-flows.filter(n=>n<0).reduce((a,n)=>a+n,0),
    netCash:netCash(rows),
    pending:figures.pendingReceivables,overdue:figures.overdueReceivables,
  };
}

export function monthComparison(state:HQState, month:string):ReviewComparison {
  const start=startOfMonth(parse(month+"-01"));
  const range=(d:Date)=>({from:toISO(d),to:toISO(new Date(d.getFullYear(),d.getMonth()+1,0))});
  const previous=subMonths(start,1);
  const lastYear=subMonths(start,12);
  return {
    current:reviewPeriod(state,range(start),format(start,"MMMM yyyy")),
    previous:reviewPeriod(state,range(previous),format(previous,"MMMM yyyy")),
    lastYear:reviewPeriod(state,range(lastYear),format(lastYear,"MMMM yyyy")),
  };
}

/** 12 months of monthly figures, including zero months for honest charts. */
export function monthlyReview(state:HQState, throughMonth:string, count=12):ReviewPeriod[] {
  const end=startOfMonth(parse(throughMonth+"-01"));
  const length=Math.max(1,Math.min(60,Math.trunc(count)));
  return Array.from({length},(_,i)=>{
    const first=addMonths(end,i-length+1);
    return reviewPeriod(state,{
      from:toISO(first),
      to:toISO(new Date(first.getFullYear(),first.getMonth()+1,0)),
    },format(first,"MMM yy"));
  });
}

/** Account-level reconciled balance as of end date; all values are reporting-currency minor units. */
export function accountSnapshot(state:HQState, asOf:string) {
  return state.accounts.map(a=>{
    let balance=a.openingBalanceMinor;
    for(const t of state.transactions) {
      if(t.date>asOf || t.status!=="paid") continue;
      if(t.type==="transfer"){
        if(t.accountId===a.id)balance-=t.reportingAmountMinor;
        if(t.toAccountId===a.id)balance+=t.reportingAmountMinor;
      } else if(t.accountId===a.id) {
        balance+=cashEffect(t);
      }
    }
    return {...a,balanceMinor:balance};
  });
}

export function financeReviewTotals(state:HQState, asOf:string) {
  const accounts=accountSnapshot(state,asOf);
  const sum=accounts.reduce((a,acc)=>a+acc.balanceMinor,0);
  return {
    accounts,fromAccounts:sum,fromLedger:cashBalance(state,asOf),reconciled:sum===cashBalance(state,asOf)
  };
}
