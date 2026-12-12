import {describe,it,expect} from "vitest";
import {enrollmentQrImage} from "./enrollment-qr";
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M0 0h10v10H0z"/></svg>';
const expected="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
describe("local enrollment QR image",()=>{
 it("accepts raw and data URL provider SVG without requesting a remote image",()=>{
  expect(enrollmentQrImage(svg)).toBe(expected);
  expect(enrollmentQrImage("data:image/svg+xml;utf-8,"+svg)).toBe(expected);
  expect(enrollmentQrImage("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg))).toBe(expected);
  expect(enrollmentQrImage("data:image/svg+xml;base64,"+btoa(svg))).toBe(expected);
 });
 it("rejects external URLs, active markup and malformed or oversized data",()=>{
  for(const v of [null,"https://external.example/qr","data:text/html,<svg></svg>","<svg><script>alert(1)</script></svg>","<svg><image href='https://external.example'/></svg>","<svg onload='x'></svg>","<svg><foreignObject/></svg>","<svg><path style='fill:url(https://external.example)'/></svg>","<svg>","data:image/svg+xml,%ZZ","x".repeat(150001)])expect(enrollmentQrImage(v)).toBeNull();
 });
});
