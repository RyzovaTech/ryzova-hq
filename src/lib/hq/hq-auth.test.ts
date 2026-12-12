import {describe,expect,it,vi} from "vitest";
import {HQAuth,HQAuthRequestError} from "./hq-auth";
const factor="10000000-0000-0000-0000-000000000001";
const challenge="20000000-0000-0000-0000-000000000001";
const reply=(v:unknown)=>new Response(JSON.stringify(v),{status:200});
function fixture(){
 const request=vi.fn<typeof fetch>();
 const auth=new HQAuth("https://example.supabase.co","sb_publishable_test",request);
 request.mockResolvedValueOnce(reply({access_token:"first",expires_in:600})).mockResolvedValueOnce(reply({factors:[{id:factor,factor_type:"totp",status:"verified"}]})).mockResolvedValueOnce(reply(true));
 return {request,auth};
}
describe("HQ6 auth coordinator",()=>{
 it("passes the single-use Turnstile token in the GoTrue password request",async()=>{
  const {auth,request}=fixture();
  await auth.signIn("Owner@Example.com","fixture-password","fixture-captcha");
  expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body))).toEqual({email:"owner@example.com",password:"fixture-password",gotrue_meta_security:{captcha_token:"fixture-captcha"}});
  expect(await auth.accessToken()).toBeNull();
 });
 it("uses browser fetch with the global receiver rather than the adapter instance",async()=>{
  const responses=[reply({access_token:"first",expires_in:600}),reply({factors:[]}),reply(true)];
  const browserFetch=vi.fn(function(this:unknown,_input:RequestInfo|URL,_init?:RequestInit){
   if(this!==globalThis)throw new TypeError("Illegal invocation");
   return Promise.resolve(responses.shift()!);
  });
  vi.stubGlobal("fetch",browserFetch);
  try{
   const auth=new HQAuth("https://example.supabase.co","sb_publishable_test");
   await expect(auth.signIn("owner@example.com","fixture")).resolves.toEqual([]);
   expect(browserFetch).toHaveBeenCalledTimes(3);
   expect(auth.getState()).toBe("enrollment_required");
  }finally{vi.unstubAllGlobals();}
 });
 it("reports sanitized transport stage and status without credentials or response bodies",async()=>{
  const request=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("private response body",{status:400}));
  const auth=new HQAuth("https://example.supabase.co","sb_publishable_test",request);
  await expect(auth.signIn("owner@example.com","fixture-password")).rejects.toMatchObject({name:"HQAuthRequestError",stage:"password",status:400,message:"HQ password request failed (HTTP 400)."});
  expect(await auth.accessToken()).toBeNull();
  request.mockRejectedValueOnce(new Error("sensitive payload"));
  await expect(auth.signIn("owner@example.com","fixture-password")).rejects.toBeInstanceOf(HQAuthRequestError);
 });
 it("requires MFA plus server membership before releasing an access token",async()=>{
  const {request,auth}=fixture();
  await auth.signIn("owner@example.com","test-password");
  expect(auth.getState()).toBe("mfa_required");
  expect(await auth.accessToken()).toBeNull();
  request.mockResolvedValueOnce(reply({id:challenge})).mockResolvedValueOnce(reply({access_token:"second",expires_in:600})).mockResolvedValueOnce(reply([{slot:1}]));
  await auth.verify(factor,"123456");
  expect(auth.getState()).toBe("authorized");
  request.mockResolvedValueOnce(reply([{slot:1}]));
  expect(await auth.accessToken()).toBe("second");
  request.mockResolvedValueOnce(reply([]));
  expect(await auth.accessToken()).toBeNull();
  expect(auth.getState()).toBe("locked");
 });
 it("locks an unapproved account even after MFA",async()=>{
  const {request,auth}=fixture();
  request.mockReset();
  request.mockResolvedValueOnce(reply({access_token:"first",expires_in:600})).mockResolvedValueOnce(reply({factors:[]})).mockResolvedValueOnce(reply(false));
  await expect(auth.signIn("other@example.com","test-password")).rejects.toThrow("not authorized");
  expect(request).toHaveBeenCalledTimes(3);
  expect(await auth.accessToken()).toBeNull();
 });
 it("permits only approved enrollment and never releases an AAL1 token",async()=>{
  const request=vi.fn<typeof fetch>();
  const auth=new HQAuth("https://example.supabase.co","sb_publishable_test",request);
  request.mockResolvedValueOnce(reply({access_token:"first",expires_in:600})).mockResolvedValueOnce(reply({factors:[]})).mockResolvedValueOnce(reply(true));
  expect(await auth.signIn("owner@example.com","password")).toEqual([]);
  expect(auth.getState()).toBe("enrollment_required");
  expect(await auth.accessToken()).toBeNull();
  request.mockResolvedValueOnce(reply(true)).mockResolvedValueOnce(reply({id:factor,totp:{secret:"JBSWY3DPEHPK3PXP"}}));
  expect(await auth.enroll()).toEqual({id:factor,secret:"JBSWY3DPEHPK3PXP",qrImage:null});
  expect(await auth.accessToken()).toBeNull();
  request.mockResolvedValueOnce(reply({id:challenge})).mockResolvedValueOnce(new Response("{}",{status:403}));
  await expect(auth.verify(factor,"123456")).rejects.toThrow();
  expect(auth.getState()).toBe("mfa_required");
  request.mockResolvedValueOnce(reply({id:challenge})).mockResolvedValueOnce(reply({access_token:"second",expires_in:600})).mockResolvedValueOnce(reply([{slot:2}]));
  await auth.verify(factor,"123456");
  expect(auth.getState()).toBe("authorized");
 });
 it("returns the provider enrollment QR as an isolated local image",async()=>{
  const request=vi.fn<typeof fetch>();
  const auth=new HQAuth("https://example.supabase.co","sb_publishable_test",request);
  request.mockResolvedValueOnce(reply({access_token:"first",expires_in:600})).mockResolvedValueOnce(reply({factors:[]})).mockResolvedValueOnce(reply(true));
  await auth.signIn("owner@example.com","fixture");
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M0 0h10v10H0z"/></svg>';
  request.mockResolvedValueOnce(reply(true)).mockResolvedValueOnce(reply({id:factor,totp:{secret:"JBSWY3DPEHPK3PXP",qr_code:svg}}));
  const result=await auth.enroll();
  expect(result.qrImage).toBe("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg));
  expect(await auth.accessToken()).toBeNull();
 });
 it("never exposes a token after logout even if the logout request fails",async()=>{
  const {request,auth}=fixture();
  await auth.signIn("owner@example.com","test-password");
  request.mockRejectedValueOnce(new Error("offline"));
  await expect(auth.signOut()).rejects.toThrow();
  expect(await auth.accessToken()).toBeNull();
 });
});
