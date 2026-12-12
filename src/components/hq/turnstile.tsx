import {useEffect,useRef,useState} from "react";

type Widget={render:(node:HTMLElement,options:Record<string,unknown>)=>string;remove:(id:string)=>void};
type TurnstileWindow=Window&{turnstile?:Widget};
let loading:Promise<Widget>|undefined;
function load():Promise<Widget>{
 const w=window as TurnstileWindow;
 if(w.turnstile?.render)return Promise.resolve(w.turnstile);
 if(loading)return loading;
 loading=new Promise<Widget>((resolve,reject)=>{
  const script=document.createElement("script");
  script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async=true;script.referrerPolicy="no-referrer";
  const fail=()=>{window.clearTimeout(timer);script.remove();reject(new Error("Security check unavailable"));};
  const timer=window.setTimeout(fail,15000);
  script.onerror=fail;
  script.onload=()=>{window.clearTimeout(timer);if(w.turnstile?.render)resolve(w.turnstile);else fail();};
  document.head.append(script);
 }).catch(err=>{loading=undefined;throw err;});
 return loading;
}
export function HQTurnstile({siteKey,onToken}:{siteKey:string;onToken:(token:string)=>void}){
 const node=useRef<HTMLDivElement>(null);
 const [attempt,setAttempt]=useState(0);
 const [status,setStatus]=useState("Loading security check…");
 const callback=useRef(onToken);callback.current=onToken;
 useEffect(()=>{
  let active=true;let api:Widget|undefined;let id:string|undefined;
  const clear=(message:string)=>{if(active){callback.current("");setStatus(message);}};
  clear("Loading security check…");
  void load().then(widget=>{
   if(!active||!node.current)return;
   api=widget;
   id=widget.render(node.current,{sitekey:siteKey,theme:"dark",size:"flexible","response-field":false,callback:(token:unknown)=>{
    if(!active)return;
    const value=typeof token==="string"?token:"";
    callback.current(value);setStatus(value?"Security check complete.":"Complete the security check.");
   },"expired-callback":()=>clear("Security check expired. Retry."),"timeout-callback":()=>clear("Security check timed out. Retry."),"error-callback":()=>clear("Security check failed. Retry or verify the hostname configuration.")});
  }).catch(()=>clear("Security check unavailable. Retry."));
  return()=>{active=false;if(api&&id!==undefined){try{api.remove(id);}catch{}}};
 },[siteKey,attempt]);
 return <div className="space-y-2"><div ref={node}/><p className="text-xs text-muted-foreground" role="status">{status}</p><button type="button" className="text-xs underline" onClick={()=>{callback.current("");setAttempt(n=>n+1);}}>Retry security check</button><p className="text-xs text-muted-foreground">Protected by Cloudflare Turnstile. <a className="underline" href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noreferrer">Privacy information</a></p></div>;
}
