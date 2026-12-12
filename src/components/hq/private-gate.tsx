import {useEffect,useRef,useState,type FormEvent} from "react";
import {createEmptyWorkspace} from "@/lib/hq/empty-workspace";
import {HQAuth,HQAuthRequestError} from "@/lib/hq/hq-auth";
import {CoreWorkspaceRepository} from "@/lib/hq/core-repository";
import {beginPrivateWorkspace,commitPrivateWorkspace,lockPrivateWorkspace,usePrivateStatus} from "@/lib/hq/store";
import HQApp from "./app";
import {HQTurnstile} from "./turnstile";
import {buttonPrimary,buttonSecondary,inputClass,Card,FormField} from "./shared";

type Config={url:string;key:string;siteKey:string};
export function privateRequired(mode:string|undefined,hostname:string):boolean {
 return mode==="private"||hostname.toLowerCase().replace(/\.$/,"")==="hq.ryzova.com";
}
export function PrivateGate({config}:{config:Config|null}){
 const [auth]=useState(()=>{try{return config?new HQAuth(config.url,config.key):null;}catch{return null;}});
 const [step,setStep]=useState<"login"|"setup"|"mfa"|"initialize"|"workspace">("login");
 const [captchaToken,setCaptchaToken]=useState("");const [captchaGeneration,setCaptchaGeneration]=useState(0);
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");
 const [secret,setSecret]=useState("");const [code,setCode]=useState("");const [factor,setFactor]=useState("");
 const [factors,setFactors]=useState<{id:string}[]>([]);
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 const status=usePrivateStatus();const epoch=useRef(0);
 const lock=(message="")=>{epoch.current++;auth?.lock();lockPrivateWorkspace();setStep("login");setCaptchaToken("");setCaptchaGeneration(n=>n+1);setPassword("");setCode("");setSecret("");setFactor("");setFactors([]);setBusy(false);setError(message);};
 useEffect(()=>{lockPrivateWorkspace();return()=>{epoch.current++;auth?.lock();lockPrivateWorkspace();};},[auth]);
 useEffect(()=>{
  if((step!=="workspace"&&step!=="initialize")||!auth)return;
  let active=true,checking=false;
  const check=async()=>{if(checking||!active)return;checking=true;try{if(!await auth.accessToken()&&active)lock("Private session expired or access is unavailable. Sign in again.");}finally{checking=false;}};
  const timer=window.setInterval(()=>void check(),15000);
  const focus=()=>void check();window.addEventListener("focus",focus);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener("focus",focus);};
 },[step,auth]);
 useEffect(()=>{
  if(step!=="workspace"||status==="clean"||status==="locked")return;
  const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
  window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);
 },[step,status]);
 const login=async(e:FormEvent)=>{
  e.preventDefault();if(!auth||busy||!captchaToken)return;
  const attempt=++epoch.current;setBusy(true);setError("");
  const token=captchaToken;setCaptchaToken("");
  try{const list=await auth.signIn(email,password,token);if(attempt!==epoch.current)return;setFactors(list);setFactor(list[0]?.id??"");setStep(list.length?"mfa":"setup");}
  catch(err){if(attempt===epoch.current)lock(err instanceof HQAuthRequestError?err.message+" Sign-in not completed.":"Sign-in failed. Use an approved HQ account.");}
  finally{if(attempt===epoch.current){setPassword("");setBusy(false);}}
 };
 const enroll=async()=>{
  if(!auth||busy||step!=="setup")return;
  const attempt=++epoch.current;setBusy(true);setError("");
  try{const result=await auth.enroll();if(attempt!==epoch.current)return;setSecret(result.secret);setFactor(result.id);setFactors([{id:result.id}]);setStep("mfa");}
  catch{if(attempt===epoch.current)lock("Authenticator setup failed. Sign in again.");}
  finally{if(attempt===epoch.current)setBusy(false);}
 };
 const verify=async(e:FormEvent)=>{
  e.preventDefault();if(!auth||!config||busy)return;
  const attempt=++epoch.current;setBusy(true);setError("");
  try{await auth.verify(factor,code);setSecret("");const repo=new CoreWorkspaceRepository(config.url,config.key,auth.accessToken);const record=await repo.loadOptional();if(attempt!==epoch.current)return;if(record){beginPrivateWorkspace(repo,record);setStep("workspace");}else setStep("initialize");}
  catch{if(attempt===epoch.current){if(auth.getState()==="mfa_required")setError("Verification failed. Check your current authenticator code and try again.");else lock("Verification or workspace access failed. No local fallback.");}}
  finally{if(attempt===epoch.current){setCode("");setBusy(false);}}
 };
 const initialize=async()=>{
  if(!auth||!config||busy||step!=="initialize")return;
  if(!window.confirm("Initialize an empty USD test workspace? No existing records will be overwritten."))return;
  const attempt=++epoch.current;setBusy(true);setError("");
  try{
   const repo=new CoreWorkspaceRepository(config.url,config.key,auth.accessToken);
   if(await repo.loadOptional())throw new Error("Workspace already exists; sign in again.");
   const record=await repo.initialize(createEmptyWorkspace());
   if(attempt!==epoch.current)return;beginPrivateWorkspace(repo,record);setStep("workspace");
  }catch{if(attempt===epoch.current)lock("Initialization not confirmed. Sign in again; existing data was not overwritten.");}
  finally{if(attempt===epoch.current)setBusy(false);}
 };
 const logout=()=>{if(status!=="clean"&&status!=="locked"&&!window.confirm("Discard changes not confirmed by the server and sign out?"))return;const revoke=auth?.signOut();lock();void revoke?.catch(()=>setError("Local session cleared. Remote sign-out could not be confirmed."));};
 const save=async()=>{setError("");try{await commitPrivateWorkspace();}catch{setError("Save not confirmed. Your staged changes remain in memory. Sign out and reload if the server revision changed.");}};
 if(step==="workspace"&&status!=="locked")return <><div role="region" aria-label="Private workspace persistence" className="sticky top-0 z-[100] flex flex-wrap items-center gap-3 border-b border-border bg-card p-3 text-xs"><strong>Private candidate · no real data until qualified</strong><span role="status">{status==="clean"?"Server-confirmed":status==="dirty"?"Unsaved changes":status==="saving"?"Saving…":"Save not confirmed"}</span><button className={buttonPrimary} disabled={status!=="dirty"&&status!=="error"} onClick={()=>void save()}>Save workspace</button><button className={buttonSecondary} disabled={status==="saving"} onClick={logout}>Sign out</button>{error&&<p role="alert" className="basis-full text-negative">{error}</p>}</div><div inert={status==="saving"}><HQApp privateMode/></div></>;
 return <main className="grid min-h-screen place-items-center bg-background p-4"><Card className="w-full max-w-md space-y-4 p-6"><h1 className="text-xl font-semibold">Ryzova HQ · Private access</h1><p className="text-sm text-muted-foreground">Approved accounts only. Set up an authenticator on first sign-in.</p>{!auth?<p role="alert">Private workspace is not configured. Access is locked.</p>:step==="initialize"?<div className="space-y-3"><p className="text-sm">No accessible workspace was found. An authorized member can explicitly initialize a clean USD test workspace. Existing records cannot be overwritten.</p><button className={buttonPrimary} disabled={busy} onClick={()=>void initialize()}>Initialize empty workspace</button><button className={buttonSecondary} onClick={()=>lock()}>Cancel</button></div>:step==="setup"?<div className="space-y-3"><p className="text-sm">This is your first HQ authenticator setup. Use a TOTP authenticator app. This adds a factor to your shared Ryzova Core account; no global authentication settings change.</p><button className={buttonPrimary} disabled={busy} onClick={()=>void enroll()}>Set up authenticator</button><button className={buttonSecondary} onClick={()=>lock()}>Cancel</button></div>:step==="mfa"?<form className="space-y-3" onSubmit={verify}>{secret&&<div className="space-y-2"><p className="text-sm">In your authenticator app, add a time-based account named Ryzova HQ using this setup key. Keep it private and enter the current six-digit code below.</p><code className="block break-all rounded border border-border p-3 select-all">{secret}</code><p className="text-xs text-muted-foreground">Do not share this key or save it in chat. Cancelled setup may leave an unverified factor; no existing factors are removed automatically.</p></div>}<FormField label="Authenticator"><select className={inputClass} value={factor} onChange={e=>setFactor(e.target.value)}>{factors.map((f,i)=><option key={f.id} value={f.id}>Authenticator {i+1}</option>)}</select></FormField><FormField label="Six-digit code"><input required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} className={inputClass} value={code} onChange={e=>setCode(e.target.value)}/></FormField><button className={buttonPrimary} disabled={busy}>Verify and open HQ</button><button type="button" className={buttonSecondary} onClick={()=>lock()}>Cancel</button></form>:<form className="space-y-3" onSubmit={login}><FormField label="Email"><input className={inputClass} type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></FormField><FormField label="Password"><input className={inputClass} type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></FormField>{config&&<HQTurnstile key={captchaGeneration} siteKey={config.siteKey} onToken={setCaptchaToken}/>}<button className={buttonPrimary} disabled={busy||!captchaToken}>Sign in</button></form>}{error&&<p role="alert" className="text-sm text-negative">{error}</p>}</Card></main>;
}
export function HQEntry(){
 // SSR always renders a locked/loading screen; host and deployment mode resolve client-side.
 const [ready,setReady]=useState(false);useEffect(()=>setReady(true),[]);
 if(!ready)return <main className="p-6" role="status">Opening Ryzova HQ…</main>;
 const mode=import.meta.env['VITE_HQ_MODE'] as string|undefined;
 if(privateRequired(mode,window.location.hostname)){
  const url=import.meta.env['VITE_HQ_SUPABASE_URL'] as string|undefined;
  const key=import.meta.env['VITE_HQ_SUPABASE_PUBLISHABLE_KEY'] as string|undefined;
  const siteKey=import.meta.env["VITE_HQ_TURNSTILE_SITE_KEY"] as string|undefined;
  return <PrivateGate config={url&&key&&siteKey?{url,key,siteKey}:null}/>;
 }
 return <HQApp/>;
}
