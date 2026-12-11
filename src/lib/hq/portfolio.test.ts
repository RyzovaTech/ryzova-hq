import { describe, expect, it } from "vitest";
import { createSeed } from "./seed";
import { portfolioKind, validLogo, LOGO_MAX_BYTES } from "./portfolio";
import { IN_DEVELOPMENT, PRODUCT_STATUSES } from "./constants";
import { prepareQuickEntry } from "./quick-entry";

describe("HQ2 project portfolio",()=>{
  const state=createSeed();
  const product=state.products[0]!;
  it("preserves legacy records and infers legacy research",()=>{
    expect(portfolioKind({...product,status:"research"})).toBe("research");
    expect(portfolioKind({...product,kind:"internal"})).toBe("internal");
    expect(portfolioKind({...product,status:"live"})).toBe("product");
  });
  it("recognizes new stages in lifecycle and development counts",()=>{
    for(const status of ["alpha","release_candidate","discontinued","sold"]) expect(PRODUCT_STATUSES.some(s=>s.value===status)).toBe(true);
    expect(IN_DEVELOPMENT).toContain("alpha");
    expect(IN_DEVELOPMENT).toContain("release_candidate");
  });
  it("allows bounded raster signatures and rejects unsupported or oversized data",()=>{
    const png="data:image/png;base64,"+btoa("\x89PNG\r\n\x1a\n");
    expect(validLogo(png)).toBe(true);
    expect(validLogo("data:image/svg+xml;base64,"+btoa("<svg/>"))).toBe(false);
    expect(validLogo("https://example.com/logo.png")).toBe(false);
    expect(validLogo("data:image/png;base64,"+btoa("not png"))).toBe(false);
    expect(validLogo("data:image/png;base64,"+btoa("\x89PNG\r\n\x1a\n"+"a".repeat(LOGO_MAX_BYTES)))).toBe(false);
  });
  it("keeps research and internal payments linked to the original portfolio ID",()=>{
    for(const [kind,unit] of [["research","bu-research"],["internal","bu-company"]] as const){
      const s={...state,products:[{...product,kind}]};
      const result=prepareQuickEntry(s,{date:"2026-12-11",target:"product:"+product.id,type:"expense",amount:"5",description:"Hosting",accountId:state.accounts[0]!.id,fxRate:"300"});
      expect(result).toMatchObject({productId:product.id,businessUnitId:unit});
    }
  });
});
