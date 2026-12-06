import { describe, it, expect } from "vitest";
import { validateAffiliateLink } from "../src/lib/affiliate-links";

describe("Links de compra externos", () => {
  it("preserva o código de afiliação no link de compra", () => {
    expect(validateAffiliateLink("Curso", "https://pay.cakto.com.br/curso?affiliate=tereza").url).toBe("https://pay.cakto.com.br/curso?affiliate=tereza");
  });
  it("rejeita links que executem código em vez de abrir uma compra", () => {
    expect(() => validateAffiliateLink("Curso", "javascript:alert(1)")).toThrow();
  });
});