/** Convert the provider's QR SVG to an isolated image URL. No network calls.
 * Never insert provider SVG into the DOM as markup or accept a remote image URL.
 * Unsupported/malformed payloads fall back to the manual setup key. */
export function enrollmentQrImage(value:unknown):string|null{
 if(typeof value!=="string"||value.length>150000)return null;
 let svg=value.trim();
 try{
  const prefix=/^data:image\/svg\+xml(?:;charset=utf-8|;utf-8)?(;base64)?,/i.exec(svg);
  if(prefix){const payload=svg.slice(prefix[0].length);svg=prefix[1]?atob(payload):payload.trim().startsWith("<")?payload:decodeURIComponent(payload);}
 }catch{return null;}
 svg=svg.trim().replace(/^<\?xml[^>]*\?>\s*/i,"");
 if(svg.length>100000||!/^<svg(?:\s|>)/i.test(svg)||!/<\/svg>\s*$/i.test(svg))return null;
 // Reject executable/linked content even though SVG in an img is already isolated.
 if(/<!|<\? |<(?:script|foreignObject|image|use|a|style|iframe|object|embed|animate\w*|set)\b|\s(?:on\w+|(?:xlink:)?href|style)\s*=|url\s*\(/i.test(svg))return null;
 return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
}
