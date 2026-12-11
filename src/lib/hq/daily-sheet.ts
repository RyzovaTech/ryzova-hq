import type { HQState, Transaction } from "./types";
import { prepareQuickEntry, type QuickEntry } from "./quick-entry";
import { convertMinor, minorToInput } from "./money";

export type SheetRow = { id:string; entry:QuickEntry; original?:Transaction; cancel?:boolean };
export const MAX_SHEET_ROWS=100;
export function canEditSheet(t:Transaction):boolean {
  return t.currency==="USD" && t.status==="paid" && (t.type==="income"||t.type==="expense") && !t.recurringId && !(t.productId&&t.projectId);
}
export function toSheetRow(t:Transaction):SheetRow {
  if(!canEditSheet(t)) throw new Error("Use advanced Finance for this entry.");
  return {id:t.id,original:{...t,tags:[...t.tags]},entry:{date:t.date,target:t.productId?"product:"+t.productId:t.projectId?"studio:"+t.projectId:"general",type:t.type==="income"?"income":"expense",amount:minorToInput(t.amountMinor),description:t.description,accountId:t.accountId,fxRate:String(t.fxRate)}};
}
export function blankSheetRow(id:string,date:string,accountId:string,fxRate:string):SheetRow {
  return {id,entry:{date,target:"general",type:"expense",amount:"",description:"",accountId,fxRate}};
}
export function isBlankRow(row:SheetRow):boolean {
  return !row.original&&!row.cancel&&!row.entry.amount.trim()&&!row.entry.description.trim();
}
export function prepareSheetBatch(state:HQState,rows:SheetRow[],now:string):Transaction[] {
  if(rows.length>MAX_SHEET_ROWS) throw new Error("Save up to 100 rows at a time.");
  const seen=new Set<string>(); const result:Transaction[]=[];
  for(const [i,row] of rows.entries()){
    if(isBlankRow(row)) continue;
    try {
      if(!row.id||seen.has(row.id)) throw new Error("Duplicate row ID.");
      seen.add(row.id);
      const current=state.transactions.find(t=>t.id===row.id);
      if(row.original){
        if(!current||!canEditSheet(current)||JSON.stringify(current)!==JSON.stringify(row.original)) throw new Error("Record changed. Reload the sheet before editing.");
        if(row.cancel){result.push({...current,status:"cancelled"});continue;}
      }else if(current||row.cancel){throw new Error("Duplicate or invalid new record.");}
      const prepared=prepareQuickEntry(state,row.entry);
      const unchangedTarget=row.original && row.entry.target===toSheetRow(row.original).entry.target;
      const unchangedType=row.original && row.entry.type===row.original.type;
      const tx:Transaction={...row.original,...prepared,id:row.id,createdAt:row.original?.createdAt??now,reportingAmountMinor:convertMinor(prepared.amountMinor,prepared.fxRate),
        tags:row.original?.tags??[],paymentMethod:row.original?.paymentMethod??prepared.paymentMethod,
        categoryId:unchangedType?row.original?.categoryId:undefined,
        businessUnitId:unchangedTarget?row.original!.businessUnitId:prepared.businessUnitId};
      if(!Number.isSafeInteger(tx.reportingAmountMinor)||tx.reportingAmountMinor<=0) throw new Error("Converted amount is outside supported precision.");
      result.push(tx);
    }catch(err){throw new Error("Row "+(i+1)+": "+(err instanceof Error?err.message:"Invalid entry."));}
  }
  if(!result.length) throw new Error("Enter at least one transaction.");
  return result;
}
export function applySheetBatch(state:HQState,rows:SheetRow[],now:string):{transactions:Transaction[];changed:Transaction[]} {
  const changed=prepareSheetBatch(state,rows,now);
  const byId=new Map(changed.map(t=>[t.id,t]));
  const existingIds=new Set(state.transactions.map(t=>t.id));
  return {changed,transactions:[...changed.filter(t=>!existingIds.has(t.id)),...state.transactions.map(t=>byId.get(t.id)??t)]};
}
