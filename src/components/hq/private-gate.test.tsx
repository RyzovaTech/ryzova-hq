import {describe,expect,it} from "vitest";
import {render,screen} from "@testing-library/react";
import {PrivateGate,privateRequired} from "./private-gate";
describe("HQ8 private route boundary",()=>{
 it("locks the official hostname regardless of absent or demo configuration",()=>{
  expect(privateRequired(undefined,"hq.ryzova.com")).toBe(true);
  expect(privateRequired("demo","HQ.RYZOVA.COM.")).toBe(true);
  expect(privateRequired("private","preview.example.com")).toBe(true);
  expect(privateRequired(undefined,"localhost")).toBe(false);
 });
 it("shows locked configuration state rather than dashboard without credentials",()=>{
  render(<PrivateGate config={null}/>);
  expect(screen.getByRole("alert")).toHaveTextContent("Access is locked");
  expect(screen.queryByText("Daily Sheet")).toBeNull();
 });
 it("shows login rather than dashboard for configured private mode",()=>{
  render(<PrivateGate config={{url:"https://example.supabase.co",key:"sb_publishable_test",siteKey:"fixture-site-key"}}/>);
  expect(screen.getByRole("button",{name:"Sign in"})).toBeDisabled();
  expect(screen.getByText("Retry security check")).toBeInTheDocument();
  expect(screen.queryByText("Project Center")).toBeNull();
 });
});
