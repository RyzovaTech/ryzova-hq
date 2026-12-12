export const OP_ACTIONS=["approve","receipt","preview","qa","reverse","release"] as const;
export type StudioAction=typeof OP_ACTIONS[number];
export type StudioCommand={requestId:string;action:StudioAction;payload:Record<string,string|number|boolean>};
export type StudioSnapshot=Record<"requests"|"orders"|"invoices"|"previews"|"receipts",Record<string,unknown>[]>;
const keys=["requests","orders","invoices","previews","receipts"] as const;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function decodeStudioSnapshot(v:unknown):StudioSnapshot{
 if(!object(v))throw new Error("Invalid operator snapshot.");
 for(const k of keys){const rows=v[k];if(!Array.isArray(rows)||rows.length>200||rows.some(r=>!object(r)||typeof r["id"]!=="string"||!uuid.test(r["id"])))throw new Error("Invalid operator snapshot records.");}
 return v as StudioSnapshot;
}
type Field={key:string;label:string;kind:"id"|"text"|"money"|"integer"|"digest"|"confirm";source?:keyof StudioSnapshot;min?:number;max?:number};
export const ACTION_FIELDS:Record<StudioAction,readonly Field[]>={
 approve:[{key:"request_id",label:"Scope request",kind:"id",source:"requests"},{key:"scope",label:"Approved scope",kind:"text",min:20,max:2000},{key:"version",label:"Approved rate version",kind:"text",min:1,max:100},{key:"total_cents",label:"Total USD",kind:"money",min:1},{key:"advance_cents",label:"Advance USD",kind:"money",min:1},{key:"monthly_cents",label:"Monthly USD",kind:"money",min:0}],
 receipt:[{key:"invoice_id",label:"Invoice",kind:"id",source:"invoices"},{key:"amount_cents",label:"Verified amount USD",kind:"money",min:1},{key:"bank_reference",label:"Verified bank reference",kind:"text",min:1,max:200},{key:"reconciled",label:"I independently verified actual bank settlement",kind:"confirm"}],
 preview:[{key:"order_id",label:"Order",kind:"id",source:"orders"},{key:"digest",label:"Preview SHA-256",kind:"digest"},{key:"summary",label:"Preview summary",kind:"text",min:10,max:2000}],
 qa:[{key:"order_id",label:"Order",kind:"id",source:"orders"},{key:"evidence",label:"QA evidence",kind:"text",min:10,max:2000}],
 reverse:[{key:"receipt_id",label:"Receipt",kind:"id",source:"receipts"},{key:"reason",label:"Reversal reason",kind:"text",min:10,max:1000},{key:"reconciled",label:"I verified the actual bank reversal",kind:"confirm"}],
 release:[{key:"order_id",label:"Order",kind:"id",source:"orders"},{key:"preview_id",label:"Accepted preview",kind:"id",source:"previews"},{key:"digest",label:"Source ZIP SHA-256",kind:"digest"},{key:"byte_size",label:"Archive bytes",kind:"integer",min:1,max:4194304},{key:"archive_reviewed",label:"I independently verified private upload, ZIP integrity and security scanning",kind:"confirm"}]
};
export function buildStudioCommand(action:StudioAction,values:Record<string,string|boolean>,snapshot:StudioSnapshot,requestId:string):StudioCommand{
 if(!OP_ACTIONS.includes(action)||!uuid.test(requestId))throw new Error("Invalid operator command.");
 const fields=ACTION_FIELDS[action],payload:StudioCommand["payload"]={};
 for(const f of fields){
  const v=values[f.key];
  if(f.kind==="confirm"){if(v!==true)throw new Error(f.label+" is required.");payload[f.key]=true;continue;}
  if(typeof v!=="string")throw new Error(f.label+" is required.");
  const s=v.trim();
  if(f.kind==="id"){
   if(!uuid.test(s)||!f.source||!snapshot[f.source].some(r=>r["id"]===s))throw new Error("Select a current "+f.label.toLowerCase()+".");payload[f.key]=s;
  }else if(f.kind==="money"){
   if(!/^\d{1,7}(\.\d{1,2})?$/.test(s))throw new Error("Invalid "+f.label);
   const [whole,decimal=""]=s.split(".");const cents=Number(whole)*100+Number(decimal.padEnd(2,"0"));
   if(cents<(f.min??0)||cents>100000000)throw new Error("Amount outside approved bounds.");payload[f.key]=cents;
  }else if(f.kind==="integer"){
   if(!/^\d{1,9}$/.test(s)||Number(s)<(f.min??0)||Number(s)>(f.max??100000000))throw new Error("Invalid "+f.label);payload[f.key]=Number(s);
  }else if(f.kind==="digest"){
   if(!/^[0-9a-f]{64}$/.test(s))throw new Error("Enter a lowercase SHA-256 digest.");payload[f.key]=s;
  }else{if(s.length<(f.min??1)||s.length>(f.max??2000))throw new Error("Invalid "+f.label);payload[f.key]=s;}
 }
 if(action==="approve"&&Number(payload["advance_cents"])>Number(payload["total_cents"]))throw new Error("Advance exceeds total.");
 if(action==="release"&&!snapshot.previews.some(r=>r["id"]===payload["preview_id"]&&r["order_id"]===payload["order_id"]&&r["accepted"]===true))throw new Error("Select an accepted preview for this order.");
 return {requestId,action,payload};
}
