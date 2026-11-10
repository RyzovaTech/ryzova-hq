import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Cloud, Eye, EyeOff, KeyRound, LockKeyhole, RefreshCw, ShieldCheck, ShieldAlert, Smartphone, WifiOff } from "lucide-react";
import type { HQState } from "@/lib/hq/types";
import { getState, enterCloudMode, replaceCloudState, leaveCloudMode } from "@/lib/hq/store";
import { cloudMode, cloudConfigured, getCloudClient, readCloudDoc, verifyOwner, writeCloudDoc, RevisionConflictError, type CloudDoc } from "@/lib/hq/cloud";
import { buttonPrimary, buttonSecondary, inputClass } from "./shared";
import HQApp from "./app";

type GateStage = "checking" | "login" | "mfa_setup" | "mfa_challenge" | "denied" | "ready" | "error";
type CloudProgress = "synced" | "pending" | "saving" | "offline" | "conflict";

const brand = <div className="mb-8 flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl border border-[#D7B677]/40 bg-[#D7B677]/10 font-display text-4xl leading-none text-[#D7B677]">R</span><div><p className="text-sm font-semibold tracking-[.19em] text-foreground">RYZOVA</p><p className="mt-1 text-[10px] tracking-[.3em] text-[#D7B677]">HEADQUARTERS</p></div></div>;

export default function AuthGate() {
  const [stage, setStage] = useState<GateStage>("checking");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [showPassword,setShowPassword] = useState(false);
  const [otp,setOtp] = useState("");
  const [factor,setFactor] = useState("");
  const [qr,setQr] = useState("");
  const [doc,setDoc] = useState<CloudDoc|null>(null);
  const [userId,setUserId] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const checkCounter=useRef(0);

  const assess=useCallback(async()=>{
    const check=++checkCounter.current;
    if(!cloudConfigured) {setStage("error");setError("Cloud environment is incomplete. Configure the dedicated HQ Supabase URL and publishable key.");return;}
    try {
      const api=getCloudClient();
      const {data:userData,error:authErr}=await api.auth.getUser();
      if(check!==checkCounter.current)return;
      if(authErr || !userData.user) {setDoc(null);setStage("login");return;}
      const {data:levels,error:levelErr}=await api.auth.mfa.getAuthenticatorAssuranceLevel();
      if(levelErr)throw levelErr;
      if(check!==checkCounter.current)return;
      if(levels.currentLevel!=="aal2"){
        const result=await api.auth.mfa.listFactors();
        if(result.error)throw result.error;
        if(check!==checkCounter.current)return;
        const verified=result.data.totp.find(f=>f.status==="verified");
        setUserId(userData.user.id);
        if(verified){setFactor(verified.id);setStage("mfa_challenge");}
        else setStage("mfa_setup");
        return;
      }
      // The member check AND document RLS require AAL2 and explicit admin approval.
      const allowed=await verifyOwner(userData.user.id);
      if(check!==checkCounter.current)return;
      if(!allowed){setStage("denied");return;}
      const loaded=await readCloudDoc(userData.user.id);
      if(check!==checkCounter.current)return;
      setUserId(userData.user.id);setDoc(loaded);setStage("ready");setError("");
    } catch(e) {
      if(check===checkCounter.current){setStage("error");setError(e instanceof Error?e.message:"Could not verify your HQ session.");}
    }
  },[]);

  useEffect(()=>{
    if(!cloudMode || !cloudConfigured)return;
    void assess();
    const api=getCloudClient();
    const {data:{subscription}}=api.auth.onAuthStateChange((event)=>{
      if(event==="SIGNED_OUT") {checkCounter.current++;setDoc(null);setStage("login");return;}
      // Postpone async Auth API calls so they do not deadlock inside the callback.
      queueMicrotask(()=>void assess());
    });
    return()=>{checkCounter.current++;subscription.unsubscribe();};
  },[assess]);

  const signIn=async(e:FormEvent)=>{
    e.preventDefault();setBusy(true);setError("");
    try {
      const {error:err}=await getCloudClient().auth.signInWithPassword({email:email.trim(),password});
      if(err)throw err;
      setPassword("");await assess();
    } catch(e){setError(e instanceof Error?e.message:"Sign-in failed.");setStage("login");}
    finally{setBusy(false);}
  };
  const enroll=async()=>{
    setBusy(true);setError("");
    try{
      const {data,error:err}=await getCloudClient().auth.mfa.enroll({factorType:"totp",friendlyName:"Ryzova HQ authenticator"});
      if(err)throw err;
      setFactor(data.id);setQr(data.totp.qr_code);
    }catch(e){setError(e instanceof Error?e.message:"Could not enroll your authenticator.");}
    finally{setBusy(false);}
  };
  const verifyCode=async(e:FormEvent)=>{
    e.preventDefault();setBusy(true);setError("");
    try{
      if(!factor)throw new Error("Authenticator factor not found. Refresh your session.");
      if(!/^\d{6,8}$/.test(otp.trim()))throw new Error("Enter the code from your authenticator app.");
      const api=getCloudClient();
      const {data:challenge,error:challengeErr}=await api.auth.mfa.challenge({factorId:factor});
      if(challengeErr)throw challengeErr;
      const {error:verifyErr}=await api.auth.mfa.verify({factorId:factor,challengeId:challenge.id,code:otp.trim()});
      if(verifyErr)throw verifyErr;
      setOtp("");setQr("");await assess();
    }catch(e){setError(e instanceof Error?e.message:"Verification failed.");}
    finally{setBusy(false);}
  };
  const signOut=async()=>{setBusy(true);checkCounter.current++;try{await getCloudClient().auth.signOut();setDoc(null);setUserId("");setQr("");setOtp("");setStage("login");setError("");}catch(e){setError(e instanceof Error?e.message:"Could not sign out.");}finally{setBusy(false)}};

  if(!cloudMode)return <HQApp/>;
  if(stage==="ready"&&doc&&userId)return <CloudWorkspace key={userId} userId={userId} initial={doc} onSignOut={signOut}/>;

  return <main className="grid min-h-screen place-items-center bg-[#081423] px-4 py-10 text-foreground">
    <div className="w-full max-w-[430px] rounded-[28px] border border-[#D7B677]/20 bg-card p-7 shadow-2xl sm:p-9">
      {brand}
      {stage==="checking"?<div className="flex items-center gap-3 text-sm text-muted-foreground"><RefreshCw className="animate-spin text-gold" size={18}/> Verifying secure session...</div>
      :stage==="login"?<>
        <div className="mb-7"><p className="text-[10px] font-semibold uppercase tracking-[.22em] text-gold">Private founder console</p><h1 className="mt-2 font-display text-[35px] leading-tight">Welcome back.</h1><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Approved Ryzova HQ accounts only. No public signup.</p></div>
        <form onSubmit={signIn} className="space-y-4"><label className="block text-xs">Email address<input type="email" autoComplete="username" className={inputClass+" mt-1.5"} required value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <label className="block text-xs">Password<div className="relative mt-1.5"><input type={showPassword?"text":"password"} autoComplete="current-password" className={inputClass+" pr-12"} required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-label={showPassword?"Hide password":"Show password"} className="absolute right-3 top-3 text-muted-foreground" onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>
          <button type="submit" className={buttonPrimary+" !h-12 w-full"} disabled={busy}><LockKeyhole size={16}/>{busy?"Signing in...":"Sign in securely"}<ArrowRight size={16}/></button></form>
      </>:stage==="mfa_setup"||stage==="mfa_challenge"?<>
        <div className="mb-6"><p className="text-[10px] uppercase tracking-[.22em] text-gold">Required security step</p><h1 className="mt-2 font-display text-[33px]">{stage==="mfa_setup"?"Set up two-factor authentication":"Confirm it's you"}</h1><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Ryzova HQ requires a verified authenticator code before any company data can be opened.</p></div>
        {stage==="mfa_setup"&&!qr&&<button className={buttonPrimary+" w-full"} disabled={busy} onClick={enroll}><Smartphone size={17}/>{busy?"Preparing...":"Set up authenticator"}</button>}
        {stage==="mfa_setup"&&qr&&<div className="mb-5 rounded-xl border border-border bg-white p-4 text-center"><img src={qr} alt="Scan the authenticator setup QR code" className="mx-auto h-48 w-48" referrerPolicy="no-referrer"/><p className="mt-2 text-xs text-[#10243a]">Scan in your authenticator app, then enter its code.</p></div>}
        {(stage==="mfa_challenge"||!!qr)&&<form className="space-y-3" onSubmit={verifyCode}><label className="block text-xs">One-time code<input className={inputClass+" mt-2 text-center font-mono tracking-[.2em]"} inputMode="numeric" pattern="[0-9]{6,8}" autoComplete="one-time-code" required value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,"").slice(0,8))}/></label><button className={buttonPrimary+" w-full"} disabled={busy}><ShieldCheck size={16}/>{busy?"Checking...":"Verify code"}</button></form>}
        <button onClick={signOut} className="mt-6 text-xs text-muted-foreground hover:text-foreground" disabled={busy}>Sign out</button>
      </>:stage==="denied"?<><ShieldAlert className="mb-4 text-gold" size={30}/><h1 className="text-xl font-semibold">Account not approved</h1><p className="mt-3 text-sm leading-relaxed text-muted-foreground">Your identity is verified, but this account has not been added to the Ryzova HQ owner allowlist. Ask the HQ administrator to approve your exact Supabase user ID.</p><button onClick={signOut} className={buttonSecondary+" mt-6"}>Sign out</button></>
      :<><ShieldAlert className="mb-4 text-gold" size={30}/><h1 className="text-xl font-semibold">Secure workspace unavailable</h1><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{error||"Could not complete secure initialization."}</p><button onClick={()=>void assess()} className={buttonSecondary+" mt-5"}><RefreshCw size={15}/> Retry</button><button onClick={signOut} className="ml-3 text-xs text-muted-foreground">Sign out</button></>}
      {error&&stage!=="error"&&<p role="alert" className="mt-4 rounded-xl border border-negative/30 bg-negative/10 p-3 text-xs text-negative">{error}</p>}
      <p className="mt-8 border-t border-border pt-5 text-[10px] text-muted-foreground">Ryzova HQ · Owner-only workspace · MFA required. Never share one-time codes.</p>
    </div>
  </main>;
}

function CloudWorkspace({initial,userId,onSignOut}:{initial:CloudDoc;userId:string;onSignOut:()=>void}) {
  const [initialized,setInitialized]=useState(false);
  const [progress,setProgress]=useState<CloudProgress>("synced");
  const [message,setMessage]=useState("");
  const revision=useRef(initial.revision);
  const dirty=useRef(false);
  const writing=useRef(false);
  const conflict=useRef(false);
  const mounted=useRef(true);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const runRef=useRef<()=>Promise<void>>(async()=>{});

  runRef.current=async()=>{
    if(writing.current||!dirty.current||conflict.current)return;
    writing.current=true;
    try{
      while(dirty.current&&mounted.current&&!conflict.current){
        dirty.current=false;
        setProgress("saving");
        const snapshot=getState();
        try {
          const result=await writeCloudDoc(userId,revision.current,snapshot);
          revision.current=result.revision;
        }catch(e){
          dirty.current=true;
          conflict.current=e instanceof RevisionConflictError;
          setProgress(conflict.current?"conflict":"offline");
          setMessage(e instanceof Error?e.message:"Could not sync cloud records.");
          return;
        }
      }
      if(mounted.current){setProgress("synced");setMessage("");}
    }finally{writing.current=false;}
  };

  useEffect(()=>{
    mounted.current=true;
    enterCloudMode(initial.payload,()=>{
      if(!mounted.current||conflict.current)return;
      dirty.current=true;setProgress("pending");
      if(timer.current)clearTimeout(timer.current);
      timer.current=setTimeout(()=>void runRef.current(),650);
    });
    setInitialized(true);
    const refresh=async()=>{
      if(dirty.current||writing.current||conflict.current||!mounted.current)return;
      try{
        const remote=await readCloudDoc(userId);
        if(!mounted.current||dirty.current||writing.current)return;
        if(remote.revision>revision.current){revision.current=remote.revision;replaceCloudState(remote.payload);setProgress("synced");}
      }catch(e){if(mounted.current){setProgress("offline");setMessage(e instanceof Error?e.message:"Remote refresh failed.");}}
    };
    const interval=setInterval(()=>void refresh(),30000);
    const visible=()=>{if(document.visibilityState==="visible")void refresh()};
    document.addEventListener("visibilitychange",visible);
    return()=>{mounted.current=false;if(timer.current)clearTimeout(timer.current);clearInterval(interval);document.removeEventListener("visibilitychange",visible);leaveCloudMode();};
  },[userId]);

  const retry=async()=>{
    setMessage("");
    if(dirty.current){void runRef.current();return;}
    setProgress("saving");
    try{
      const latest=await readCloudDoc(userId);
      if(latest.revision>revision.current){revision.current=latest.revision;replaceCloudState(latest.payload);}
      setProgress("synced");
    }catch(e){setProgress("offline");setMessage(e instanceof Error?e.message:"Cloud refresh failed.");}
  };
  const reload=async()=>{
    const confirmed=window.confirm("Discard unsaved local edits and load the latest cloud document? This cannot be undone.");
    if(!confirmed)return;
    setMessage("");setProgress("saving");
    try{
      const latest=await readCloudDoc(userId);
      revision.current=latest.revision;dirty.current=false;conflict.current=false;
      replaceCloudState(latest.payload);setProgress("synced");
    }catch(e){setProgress("offline");setMessage(e instanceof Error?e.message:"Could not reload the cloud document.");}
  };

  const guardedSignOut=()=>{
    if((dirty.current||writing.current)&&!window.confirm("There are unsaved changes that may be lost. Sign out anyway?"))return;
    onSignOut();
  };
  if(!initialized)return <div className="grid min-h-screen place-items-center bg-[#081423] text-sm text-[#D7B677]"><RefreshCw className="mr-3 inline animate-spin"/> Loading private HQ data...</div>;
  return <div className="relative">
    <div className="fixed bottom-4 right-4 z-[90] flex max-w-[310px] items-center gap-2 rounded-xl border border-border bg-card/95 px-3 py-2 text-[11px] shadow-xl backdrop-blur">
      {progress==="synced"?<CheckCircle2 size={15} className="text-positive"/>:progress==="offline"?<WifiOff size={15} className="text-negative"/>:<Cloud size={15} className="text-gold"/>}
      <span>{progress==="synced"?"Cloud synced":progress==="saving"?"Saving...":progress==="pending"?"Unsaved changes":progress==="conflict"?"Cloud conflict":"Sync interrupted"}</span>
      {progress==="offline"&&<button className="text-gold underline" onClick={retry}>Retry</button>}
      <button className="ml-2 text-gold underline" onClick={guardedSignOut}>Sign out</button>
    </div>
    <HQApp/>
    {(progress==="conflict"||progress==="offline")&&<div role="alertdialog" aria-modal="true" aria-labelledby="sync-alert" className="fixed inset-0 z-[95] grid place-items-center bg-[#020B18]/80 p-4"><div className="max-w-md rounded-2xl border border-gold/30 bg-card p-6 shadow-2xl"><ShieldAlert size={24} className="text-gold"/><h2 id="sync-alert" className="mt-3 text-lg font-semibold">{progress==="conflict"?"Changes detected on another device":"Cloud synchronization interrupted"}</h2><p className="mt-2 text-sm text-muted-foreground">{message||"We have stopped changes until the cloud document can be reconciled."}</p><div className="mt-5 flex flex-wrap gap-2"><button onClick={reload} className={buttonPrimary}>Reload latest cloud data</button>{progress==="offline"&&<button onClick={retry} className={buttonSecondary}>Retry upload</button>}</div></div></div>}
  </div>;
}
