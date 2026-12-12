import type { AccessTokenProvider } from "./core-repository";
import {enrollmentQrImage} from "./enrollment-qr";

type Factor={id:string;factor_type:string;status:string};
type Session={access_token:string;expires_at?:number;expires_in?:number};
type AuthState="locked"|"enrollment_required"|"mfa_required"|"authorized";
export type Enrollment={id:string;secret:string;qrImage:string|null};
export class HQAuthRequestError extends Error {
 constructor(readonly stage:"password"|"identity"|"membership"|"mfa"|"session",readonly status:number|null){
  super("HQ "+stage+" request "+(status===null?"could not reach the server":"failed (HTTP "+status+")")+".");
  this.name="HQAuthRequestError";
 }
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const object=(v:unknown):Record<string,unknown>=>{
 if(!v||typeof v!=="object"||Array.isArray(v)) throw new Error("Unexpected authentication response.");
 return v as Record<string,unknown>;
};
/** In-memory session coordinator. Never uses localStorage, cookies, refresh tokens or signup.
 * Database membership and session checks are authoritative; decoded JWT claims are UI hints only.
 * Enrollment requires a separate live membership check; AAL1 never receives workspace access. */
export class HQAuth {
 private token:string|null=null;
 private expires=0;
 private epoch=0;
 private status:AuthState="locked";
 private enrollmentId:string|null=null;
 private factorIds=new Set<string>();
 private readonly origin:string;
 constructor(url:string,private readonly key:string,private readonly request:typeof fetch=fetch){
   const u=new URL(url);
   if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash||!u.hostname.endsWith(".supabase.co")||!key.startsWith("sb_publishable_"))throw new Error("Invalid HQ Auth configuration.");
   this.origin=u.origin;
 }
 private async call(path:string,method:"GET"|"POST",token:string|null,body?:unknown,profile?:string){
   const stage=path.startsWith("/auth/v1/token")?"password":path==="/auth/v1/user"?"identity":path.startsWith("/rest/v1/")?"membership":path.startsWith("/auth/v1/factors")?"mfa":"session";
   let response:Response;
   try{response=await this.request.call(globalThis,this.origin+path,{method,headers:{apikey:this.key,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(profile?{"Accept-Profile":profile,"Content-Profile":profile}:{})},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),...(body===undefined?{}:{body:JSON.stringify(body)})});}catch{throw new HQAuthRequestError(stage,null);}
   if(!response.ok)throw new HQAuthRequestError(stage,response.status);
   return response.status===204?null:await response.json() as unknown;
 }
 private accept(raw:unknown){
   const s=object(raw) as Partial<Session>;
   if(typeof s.access_token!=="string"||!s.access_token)throw new Error("Invalid session response.");
   const expiry=typeof s.expires_at==="number"?s.expires_at:Date.now()/1000+(typeof s.expires_in==="number"?s.expires_in:0);
   if(!Number.isFinite(expiry)||expiry<=Date.now()/1000)throw new Error("Expired authentication response.");
   this.token=s.access_token;this.expires=expiry;
 }
 private ensure(epoch:number){if(epoch!==this.epoch)throw new Error("Authentication attempt superseded.");}
 private current(){if(!this.token||this.expires<=Date.now()/1000){this.lock();throw new Error("Session expired. Sign in again.");}return this.token;}
 getState():AuthState {if(this.expires<=Date.now()/1000&&this.token)this.lock();return this.status;}
 lock(){this.epoch++;this.token=null;this.expires=0;this.status="locked";this.enrollmentId=null;this.factorIds.clear();}
 async signIn(email:string,password:string,captchaToken?:string):Promise<Factor[]> {
   this.lock();const epoch=this.epoch;
   try{
     const raw=await this.call("/auth/v1/token?grant_type=password","POST",null,{email:email.trim().toLowerCase(),password,...(captchaToken?{gotrue_meta_security:{captcha_token:captchaToken}}:{})});
     this.ensure(epoch);this.accept(raw);
     const user=object(await this.call("/auth/v1/user","GET",this.current()));this.ensure(epoch);
     const factors=Array.isArray(user["factors"])?user["factors"].filter((f):f is Factor=>!!f&&typeof f==="object"&&typeof f.id==="string"&&uuid.test(f.id)&&f.factor_type==="totp"&&f.status==="verified"):[];
     await this.checkEnrollment();this.ensure(epoch);
     this.factorIds=new Set(factors.map(f=>f.id));
     this.status=factors.length?"mfa_required":"enrollment_required";return factors;
   }catch(err){if(epoch===this.epoch)this.lock();throw err;}
 }
 private async checkEnrollment(){
   const allowed=await this.call("/rest/v1/rpc/enrollment_allowed","POST",this.current(),{},"hq");
   if(allowed!==true)throw new Error("HQ account is not authorized.");
 }
 async enroll():Promise<Enrollment>{
   if(this.status!=="enrollment_required"||this.enrollmentId)throw new Error("Authenticator setup is not available.");
   const epoch=this.epoch;
   try{
     await this.checkEnrollment();this.ensure(epoch);
     const raw=object(await this.call("/auth/v1/factors","POST",this.current(),{factor_type:"totp",friendly_name:"Ryzova HQ "+crypto.randomUUID().slice(0,8)}));this.ensure(epoch);
     const id=raw["id"],totp=object(raw["totp"]),secret=totp["secret"];
     if(typeof id!=="string"||!uuid.test(id)||typeof secret!=="string"||!/^[A-Z2-7]{16,128}={0,6}$/i.test(secret))throw new Error("Invalid authenticator setup response.");
     this.enrollmentId=id;this.factorIds.add(id);this.status="mfa_required";
     return {id,secret,qrImage:enrollmentQrImage(totp["qr_code"])};
   }catch(err){if(epoch===this.epoch)this.lock();throw err;}
 }
 async verify(factorId:string,code:string){
   if(this.status!=="mfa_required"||!this.factorIds.has(factorId)||!uuid.test(factorId)||!/^\d{6}$/.test(code))throw new Error("Enter a valid authenticator code.");
   const epoch=this.epoch;
   let elevated=false;
   try{
     const challenge=object(await this.call("/auth/v1/factors/"+factorId+"/challenge","POST",this.current(),{}));this.ensure(epoch);
     if(typeof challenge["id"]!=="string"||!uuid.test(challenge["id"]))throw new Error("Invalid MFA challenge.");
     const verified=await this.call("/auth/v1/factors/"+factorId+"/verify","POST",this.current(),{challenge_id:challenge["id"],code});this.ensure(epoch);elevated=true;this.accept(verified);
     await this.checkMembership();this.ensure(epoch);this.enrollmentId=null;this.factorIds.clear();this.status="authorized";
   }catch(err){if(epoch===this.epoch&&elevated)this.lock();throw err;}
 }
 private async checkMembership(){
   const rows=await this.call("/rest/v1/members?select=slot","GET",this.current(),undefined,"hq");
   if(!Array.isArray(rows)||rows.length!==1||![1,2].includes(object(rows[0])["slot"] as number))throw new Error("HQ account is not authorized.");
 }
 readonly accessToken:AccessTokenProvider=async()=>{
   if(this.getState()!=="authorized")return null;
   const epoch=this.epoch;
   try{await this.checkMembership();this.ensure(epoch);return this.current();}
   catch{if(epoch===this.epoch)this.lock();return null;}
 };
 async signOut(){
   const token=this.token;this.lock();
   if(token)await this.call("/auth/v1/logout?scope=local","POST",token);
 }
}
