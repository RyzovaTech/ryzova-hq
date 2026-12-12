import type {AccessTokenProvider} from "./core-repository";
import {validLogo,LOGO_MAX_BYTES} from "./portfolio";
import type {HQState} from "./types";

const prefix="hq-asset:";
const pathPattern=/^logos\/[a-f0-9]{64}\.(png|jpeg|webp)$/;
type LogoRecord={logoDataUrl?:string|undefined};

function decode(data:string){
 if(!validLogo(data))throw new Error("Invalid private logo.");
 const match=/^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(data)!;
 const bytes=Uint8Array.from(atob(match[2]!),c=>c.charCodeAt(0));
 return {bytes,kind:match[1]!};
}
async function pathFor(data:string){
 const {bytes,kind}=decode(data);
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 return "logos/"+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("")+"."+kind;
}
function refPath(ref:string){
 const path=ref.slice(prefix.length);
 if(!ref.startsWith(prefix)||!pathPattern.test(path))throw new Error("Invalid private asset reference.");
 return path;
}
export function validStoredLogo(value:unknown):boolean {
 return value===undefined||value===""||(typeof value==="string"&&(validLogo(value)||(value.startsWith(prefix)&&pathPattern.test(value.slice(prefix.length)))));
}

/** Content-addressed private assets. No public URLs, signed links, overwrite or deletion.
 * The workspace revision references only already-uploaded objects. Failed workspace
 * commits may leave unreferenced objects; retention/cleanup requires operator review. */
export class PrivateAssets {
 private readonly cache=new Map<string,string>();
 constructor(private readonly origin:string,private readonly key:string,private readonly token:AccessTokenProvider,private readonly request:typeof fetch){}
 private async call(method:"GET"|"POST",path:string,body?:Uint8Array,kind?:string){
  if(!pathPattern.test(path))throw new Error("Invalid private asset path.");
  const token=await this.token();
  if(!token)throw new Error("Private asset access requires authentication.");
  const headers:Record<string,string>={apikey:this.key,Authorization:"Bearer "+token};
  if(body){headers["Content-Type"]="image/"+kind;headers["x-upsert"]="false";}
  return this.request.call(globalThis,this.origin+"/storage/v1/object/"+(method==="GET"?"authenticated/":"")+"hq-assets/"+path,{method,headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),...(body?{body:body.buffer as ArrayBuffer}:{})});
 }
 private async read(path:string):Promise<string|null>{
  const response=await this.call("GET",path);
  if(response.status===404||response.status===400)return null;
  if(!response.ok)throw new Error("Private logo download failed ("+response.status+").");
  const buffer=await response.arrayBuffer();
  if(buffer.byteLength>LOGO_MAX_BYTES)throw new Error("Private logo exceeds size limit.");
  const kind=path.split(".").at(-1);
  const data="data:image/"+kind+";base64,"+btoa(String.fromCharCode(...new Uint8Array(buffer)));
  if(await pathFor(data)!==path)throw new Error("Private logo integrity check failed.");
  return data;
 }
 async store(data:string):Promise<string>{
  const path=await pathFor(data);
  if(this.cache.get(path)===data)return prefix+path;
  const {bytes,kind}=decode(data);
  let existing=await this.read(path);
  if(existing===null){
   const response=await this.call("POST",path,bytes,kind);
   if(!response.ok&&![400,409].includes(response.status))throw new Error("Private logo upload failed ("+response.status+").");
   existing=await this.read(path);
  }
  if(existing===null||await pathFor(existing)!==path)throw new Error("Private logo upload not verified.");
  this.cache.set(path,existing);
  return prefix+path;
 }
 async load(ref:string):Promise<string>{
  const path=refPath(ref);
  const known=this.cache.get(path);if(known)return known;
  const data=await this.read(path);
  if(data===null)throw new Error("Referenced private logo is missing.");
  this.cache.set(path,data);return data;
 }
 private async transform<T extends LogoRecord>(records:T[],upload:boolean):Promise<T[]>{
  const out:T[]=[];
  for(const record of records){
   const logo=record.logoDataUrl;
   if(!logo){out.push(record);continue;}
   if(!validStoredLogo(logo))throw new Error("Invalid logo reference.");
   const value=upload?(logo.startsWith(prefix)?(await this.load(logo),logo):await this.store(logo)):(logo.startsWith(prefix)?await this.load(logo):logo);
   out.push({...record,logoDataUrl:value});
  }
  return out;
 }
 async pack(s:HQState):Promise<HQState>{return {...s,products:await this.transform(s.products,true),projects:await this.transform(s.projects,true)};}
 async unpack(s:HQState):Promise<HQState>{return {...s,products:await this.transform(s.products,false),projects:await this.transform(s.projects,false)};}
}
