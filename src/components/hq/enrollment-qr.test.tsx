import {describe,it,expect} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import {EnrollmentQr} from "./enrollment-qr";
describe("HQ authenticator enrollment",()=>{
 it("renders QR as img with manual fallback collapsed and opens fallback on error",()=>{
  const qr="data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E";
  const {container}=render(<EnrollmentQr secret="FIXTUREONLY" qrImage={qr}/>);
  const img=screen.getByRole("img");
  expect(img).toHaveAttribute("src",qr);
  expect(container.querySelector("details")).not.toHaveAttribute("open");
  fireEvent.error(img);
  expect(screen.queryByRole("img")).toBeNull();
  expect(container.querySelector("details")).toHaveAttribute("open");
 });
 it("keeps manual setup usable when QR is absent",()=>{
  const {container}=render(<EnrollmentQr secret="FIXTUREONLY" qrImage={null}/>);
  expect(screen.queryByRole("img")).toBeNull();
  expect(container.querySelector("details")).toHaveAttribute("open");
 });
});
