import type {HQState} from "./types";
import {convertMinor} from "./money";

/** Explicit management-currency restatement, not an audited historical FX reconstruction.
 * Original currency amounts survive; USD-origin records use their original cents.
 * All other LKR amounts use the approved restatement rate, backed up by caller. */
export function restateToUSD(state:HQState,lkrPerUSD:number):HQState {
 if(state.reportingCurrency==="USD")return state;
 if(state.reportingCurrency!=="LKR"||!Number.isFinite(lkrPerUSD)||lkrPerUSD<1||lkrPerUSD>1000000)throw new Error("Enter a valid LKR per USD restatement rate.");
 const rate=1/lkrPerUSD;
 const money=(n:number,r:number)=>{
   if(!Number.isSafeInteger(n)||!Number.isFinite(r)||r<=0)throw new Error("Invalid legacy monetary record.");
   const result=convertMinor(n,r);
   if(!Number.isSafeInteger(result))throw new Error("USD amount outside supported precision.");
   return result;
 };
 const original=(currency:string,n:number)=>{
   if(currency!=="USD"&&currency!=="LKR")throw new Error("Unsupported legacy currency: "+currency);
   const fxRate=currency==="USD"?1:rate;
   return {fxRate,reportingAmountMinor:money(n,fxRate)};
 };
 return {...state,reportingCurrency:"USD",
  transactions:state.transactions.map(t=>({...t,...original(t.currency,t.amountMinor)})),
  valuations:state.valuations.map(v=>({...v,...original(v.currency,v.amountMinor),scenario:v.scenario?{...v.scenario,annualRevenueMinor:money(v.scenario.annualRevenueMinor,rate)}:undefined})),
  accounts:state.accounts.map(a=>({...a,openingBalanceMinor:money(a.openingBalanceMinor,rate)})),
  budgets:state.budgets.map(b=>({...b,monthlyLimitMinor:money(b.monthlyLimitMinor,rate)})),
  projects:state.projects.map(p=>({...p,fxRate:original(p.currency,p.contractValueMinor).fxRate})),
  charts:state.charts.map(c=>({...c,currency:"USD"})),
  ui:{...state.ui,displayCurrency:"USD"},
 };
}
