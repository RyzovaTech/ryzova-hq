import {useState} from "react";
/** First-time enrollment only; parent clears credentials on lock/verification. */
export function EnrollmentQr({secret,qrImage}:{secret:string;qrImage:string|null}){
 const [failed,setFailed]=useState(false);
 const showQr=!!qrImage&&!failed;
 return <div className="space-y-3">
  {showQr?<><p className="text-sm">Open your authenticator app, choose Add account, then scan this QR code.</p><div className="mx-auto w-fit rounded-lg bg-white p-4"><img src={qrImage!} alt="Scan this QR code in your authenticator app" width={224} height={224} className="block h-56 w-56 object-contain [image-rendering:pixelated]" onError={()=>setFailed(true)} /></div></>:<p className="text-sm">QR code unavailable. Add a time-based account named Ryzova HQ using the manual setup key below.</p>}
  <details open={!showQr}><summary className="cursor-pointer text-sm text-muted-foreground">Enter setup key manually instead</summary><code className="mt-2 block break-all rounded border border-border p-3 select-all">{secret}</code></details>
  <p className="text-sm">Enter the current six-digit code from your authenticator below.</p>
  <p className="text-xs text-muted-foreground">Keep the QR code and setup key private. Do not screenshot or share them. Cancelled setup may leave an unverified factor; existing factors are not removed automatically.</p>
 </div>;
}
