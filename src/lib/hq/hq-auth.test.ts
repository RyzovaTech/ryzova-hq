import {describe,expect,it,vi} from "vitest";
import {HQAuth} from "./hq-auth";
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
  expect(await auth.enroll()).toEqual({id:factor,secret:"JBSWY3DPEHPK3PXP"});
  expect(await auth.accessToken()).toBeNull();
  request.mockResolvedValueOnce(reply({id:challenge})).mockResolvedValueOnce(new Response("{}",{status:403}));
  await expect(auth.verify(factor,"123456")).rejects.toThrow();
  expect(auth.getState()).toBe("mfa_required");
  request.mockResolvedValueOnce(reply({id:challenge})).mockResolvedValueOnce(reply({access_token:"second",expires_in:600})).mockResolvedValueOnce(reply([{slot:2}]));
  await auth.verify(factor,"123456");
  expect(auth.getState()).toBe("authorized");
 });
 it("never exposes a token after logout even if the logout request fails",async()=>{
  const {request,auth}=fixture();
  await auth.signIn("owner@example.com","test-password");
  request.mockRejectedValueOnce(new Error("offline"));
  await expect(auth.signOut()).rejects.toThrow();
  expect(await auth.accessToken()).toBeNull();
 });
});
