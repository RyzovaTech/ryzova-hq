import type { Product, PortfolioKind } from "./types";

export const PORTFOLIO_KINDS: {value:PortfolioKind;label:string}[] = [
  {value:"product",label:"Product"}, {value:"research",label:"Research"}, {value:"internal",label:"Internal system"},
];
export function portfolioKind(product:Product):PortfolioKind {
  return product.kind ?? (product.status==="research" ? "research" : "product");
}
export const LOGO_MAX_BYTES = 48 * 1024;
export function validLogo(value:string):boolean {
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || !match[2] || match[2].length > Math.ceil(LOGO_MAX_BYTES/3)*4) return false;
  try {
    const bytes=atob(match[2]);
    if (bytes.length>LOGO_MAX_BYTES) return false;
    if(match[1]==="png") return bytes.startsWith("\x89PNG\r\n\x1a\n");
    if(match[1]==="jpeg") return bytes.startsWith("\xff\xd8\xff");
    return bytes.startsWith("RIFF") && bytes.slice(8,12)==="WEBP";
  } catch { return false; }
}
export async function readLogo(file:File):Promise<string> {
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>LOGO_MAX_BYTES) throw new Error("Choose a PNG, JPEG or WebP logo up to 48 KB.");
  const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("Could not read logo."));
    reader.onerror=()=>reject(new Error("Could not read logo."));
    reader.readAsDataURL(file);
  });
  if(!validLogo(data)) throw new Error("Invalid image file.");
  return data;
}
