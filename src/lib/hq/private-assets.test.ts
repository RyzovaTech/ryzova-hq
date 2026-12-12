import {describe,expect,it,vi} from "vitest";
import {webcrypto} from "node:crypto";
import {PrivateAssets,validStoredLogo} from "./private-assets";
import {createSeed} from "./seed";
const logo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=";
const bytes=Uint8Array.from(atob(logo.split(",")[1]!),c=>c.charCodeAt(0));
describe("HA4 private asset transport",()=>{
 it("uploads once, stores a content reference and hydrates without a public URL",async()=>{
  vi.stubGlobal("crypto",webcrypto);
  try{
   const request=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:404})).mockResolvedValueOnce(new Response("{}",{status:200})).mockResolvedValueOnce(new Response(bytes.buffer,{status:200}));
   const repo=new PrivateAssets("https://example.supabase.co","sb_publishable_test",async()=>"token",request);
   const s=createSeed();s.products[0]={...s.products[0]!,logoDataUrl:logo};
   const wire=await repo.pack(s);const ref=wire.products[0]!.logoDataUrl!;
   expect(ref).toMatch(/^hq-asset:logos\/[a-f0-9]{64}\.png$/);
   expect(JSON.stringify(wire)).not.toContain(logo);
   expect((await repo.unpack(wire)).products[0]!.logoDataUrl).toBe(logo);
   expect(request).toHaveBeenCalledTimes(3);
   expect(request.mock.calls[1]?.[1]?.headers).toMatchObject({"x-upsert":"false",Authorization:"Bearer token"});
   const freshRequest=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(bytes.buffer,{status:200}));
   const fresh=new PrivateAssets("https://example.supabase.co","sb_publishable_test",async()=>"token",freshRequest);
   expect((await fresh.unpack(wire)).products[0]!.logoDataUrl).toBe(logo);
   expect(freshRequest.mock.calls[0]?.[0]).toContain("/object/authenticated/hq-assets/");
  }finally{vi.unstubAllGlobals();}
 });
 it("rejects arbitrary paths and fails closed without a session",async()=>{
  vi.stubGlobal("crypto",webcrypto);
  try{
   const request=vi.fn<typeof fetch>();
   const repo=new PrivateAssets("https://example.supabase.co","sb_publishable_test",async()=>null,request);
   expect(validStoredLogo("hq-asset:../../other")).toBe(false);
   await expect(repo.load("hq-asset:../../other")).rejects.toThrow();
   await expect(repo.store(logo)).rejects.toThrow("authentication");
   expect(request).not.toHaveBeenCalled();
  }finally{vi.unstubAllGlobals();}
 });
});
