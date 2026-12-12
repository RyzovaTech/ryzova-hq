import type {HQState,Transaction} from "./types";

/** ST2.7: manually reconciled export, not a trusted transport or payment verifier.
 * The operator must independently confirm provenance and bank settlement.
 * Stable IDs and conflict checks prevent repeated import, never overwrite entries. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const eventId=/^studio:(receipt|reversal):([0-9a-f-]+)$/;
export type StudioReceiptEvent={source_id:string;amount_cents:number;occurred_at:string;event_type:"income"|"reversal";order_id:string};
function object(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==="object"&&!Array.isArray(v);}
function parseEvent(v:unknown):StudioReceiptEvent{
 if(!object(v)||Object.keys(v).length!==5)throw new Error("Invalid Studio event.");
 const id=v["source_id"],amount=v["amount_cents"],at=v["occurred_at"],kind=v["event_type"],order=v["order_id"];
 const match=typeof id==="string"?eventId.exec(id):null;
 if(!match||!uuid.test(match[2]??"")||typeof amount!=="number"||!Number.isSafeInteger(amount)||amount<=0||amount>100000000||
 typeof at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at||
 (kind!=="income"&&kind!=="reversal")||match[1]!== (kind==="income"?"receipt":"reversal")||typeof order!=="string"||!uuid.test(order))throw new Error("Invalid Studio event values.");
 return {source_id:id as string,amount_cents:amount,occurred_at:at,event_type:kind,order_id:order};
}
export function parseStudioReceiptExport(raw:string):StudioReceiptEvent[]{
 if(raw.length>500000)throw new Error("Export too large. Use batches of up to 500 events.");
 let value:unknown;
 try{value=JSON.parse(raw);}catch{throw new Error("Enter a valid Studio receipt JSON export.");}
 if(!Array.isArray(value)||value.length<1||value.length>500)throw new Error("Expected 1–500 receipt events.");
 return value.map(parseEvent);
}
function makeTransaction(e:StudioReceiptEvent,accountId:string):Transaction{
 return {id:e.source_id,date:e.occurred_at.slice(0,10),type:e.event_type==="income"?"income":"refund",amountMinor:e.amount_cents,currency:"USD",fxRate:1,reportingAmountMinor:e.amount_cents,businessUnitId:"bu-studio",paymentMethod:"bank_transfer",accountId,description:e.event_type==="income"?"Studio verified receipt (reviewed import)":"Studio receipt reversal (reviewed import)",reference:e.source_id,status:"paid",notes:"Studio order "+e.order_id,tags:["studio-receipt-import"],createdAt:e.occurred_at};
}
function same(a:Transaction,b:Transaction){
 return a.id===b.id&&a.date===b.date&&a.type===b.type&&a.amountMinor===b.amountMinor&&a.currency===b.currency&&a.fxRate===b.fxRate&&a.reportingAmountMinor===b.reportingAmountMinor&&a.businessUnitId===b.businessUnitId&&a.accountId===b.accountId&&a.reference===b.reference&&a.status===b.status&&a.createdAt===b.createdAt&&a.notes===b.notes&&a.tags.includes("studio-receipt-import");
}
/** Pure plan: no side effects. Any conflict rejects the entire batch. */
export function planStudioReceiptImport(state:HQState,raw:string,accountId:string){
 if(state.reportingCurrency!=="USD"||!state.businessUnits.some(b=>b.id==="bu-studio"&&b.kind==="studio"))throw new Error("USD Studio business unit required.");
 if(!state.accounts.some(a=>a.id===accountId&&a.currency==="USD"))throw new Error("Select the reconciled USD bank account.");
 const account=state.accounts.find(a=>a.id===accountId);
 if(account?.type!=="bank")throw new Error("A configured USD bank account is required for this bank-transfer import.");
 const events=parseStudioReceiptExport(raw).sort((a,b)=>Number(a.event_type==="reversal")-Number(b.event_type==="reversal")||a.occurred_at.localeCompare(b.occurred_at));
 const ledger=new Map(state.transactions.map(t=>[t.id,t]));
 const additions:Transaction[]=[];let replayed=0;
 for(const e of events){
  const next=makeTransaction(e,accountId);
  const existing=ledger.get(next.id);
  if(existing){if(!same(existing,next))throw new Error("Conflicting existing Studio event: "+next.id);replayed++;continue;}
  if(state.transactions.some(t=>t.reference===next.reference))throw new Error("Existing manual reference requires reconciliation: "+next.reference);
  if(e.event_type==="reversal"){
   const original=ledger.get(e.source_id.replace("studio:reversal:","studio:receipt:"));
   if(!original||original.type!=="income"||original.status!=="paid"||original.amountMinor!==next.amountMinor||original.accountId!==accountId||original.currency!=="USD"||original.fxRate!==1||original.reportingAmountMinor!==next.amountMinor||original.businessUnitId!=="bu-studio"||original.notes!==next.notes||!original.tags.includes("studio-receipt-import")||original.createdAt>next.createdAt)throw new Error("Reversal requires a matching earlier imported receipt.");
  }
  ledger.set(next.id,next);additions.push(next);
 }
 return {additions,replayed,incomeMinor:additions.filter(t=>t.type==="income").reduce((n,t)=>n+t.amountMinor,0),refundMinor:additions.filter(t=>t.type==="refund").reduce((n,t)=>n+t.amountMinor,0)};
}
