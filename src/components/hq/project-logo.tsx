import { useRef, useState } from "react";
import { Box } from "lucide-react";
import { readLogo, validLogo } from "@/lib/hq/portfolio";
import { buttonSecondary } from "./shared";

export function ProjectLogo({value,name}:{value?:string|undefined;name:string}) {
  return <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-gold/20 bg-gold/10 text-gold">{value&&validLogo(value)?<img src={value} alt={name+" logo"} className="h-full w-full object-contain"/>:<Box size={22} aria-hidden/>}</span>;
}
export function LogoEditor({value,onChange}:{value?:string|undefined;onChange:(value:string)=>void}) {
  const [error,setError]=useState("");const [busy,setBusy]=useState(false);const sequence=useRef(0);
  return <div className="space-y-2"><p className="text-xs font-medium">Project logo (optional)</p><div className="flex flex-wrap items-center gap-3"><ProjectLogo value={value} name="Preview"/><input aria-label="Upload project logo" type="file" accept="image/png,image/jpeg,image/webp" className="max-w-full text-xs" onChange={async e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(!file)return;const n=++sequence.current;setBusy(true);setError("");try{const data=await readLogo(file);if(n===sequence.current)onChange(data);}catch(err){if(n===sequence.current)setError(err instanceof Error?err.message:"Invalid logo.");}finally{if(n===sequence.current)setBusy(false);}}}/>{(value||busy)&&<button className={buttonSecondary} type="button" onClick={()=>{sequence.current++;setBusy(false);setError("");onChange("");}}>Remove logo</button>}</div><p className="text-xs text-muted-foreground">PNG, JPEG or WebP up to 48 KB. Private mode stores logos in authenticated storage when saved. Demo mode stays local.</p>{busy&&<p role="status" className="text-xs">Reading image…</p>}{error&&<p role="alert" className="text-xs text-negative">{error}</p>}</div>;
}
