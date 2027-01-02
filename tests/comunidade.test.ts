import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  validateComment,
  displayNameFor,
  canDeleteComment,
  AURILUNA_PLANS,
} from "../src/lib/comunidade";

describe("Comunidade Auriluna", () => {
  it("aceita comentário normal e apara espaços", () => {
    expect(validateComment("  Adorei a dica!  ")).toBe("Adorei a dica!");
  });
  it("rejeita comentário vazio ou longo demais", () => {
    expect(() => validateComment("   ")).toThrow();
    expect(() => validateComment("a".repeat(1001))).toThrow();
  });
  it("usa o nome de exibição ou o começo do e-mail", () => {
    expect(
      displayNameFor({ email: "maria@exemplo.com", user_metadata: { display_name: "Maria" } }),
    ).toBe("Maria");
    expect(displayNameFor({ email: "maria@exemplo.com" })).toBe("maria");
  });
  it("mostra os preços reais com total de checkout", () => {
    expect(AURILUNA_PLANS.map((p) => p.checkoutTotal)).toEqual([
      "R$ 37,99 no checkout",
      "R$ 97,99 no checkout",
    ]);
  });
  it("só autora ou admin apaga comentário", () => {
    const comment = { user_id: "dona-do-comentario" };
    expect(canDeleteComment(comment, "dona-do-comentario", false)).toBe(true);
    expect(canDeleteComment(comment, "outra-membro", true)).toBe(true);
    expect(canDeleteComment(comment, "outra-membro", false)).toBe(false);
    expect(canDeleteComment(comment, null, true)).toBe(false);
    expect(canDeleteComment(comment, undefined, false)).toBe(false);
  });
  it("migração protege mural e comentários com RLS", () => {
    const sql = readFileSync("drizzle/migrations/0016_comunidade_auriluna.sql", "utf8");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("has_role((select auth.uid()), 'admin')");
    expect(sql).toContain("user_id = (select auth.uid())");
    expect(sql).not.toContain("TO anon");
  });
  it("página não promete ganho nem vídeo com fala", () => {
    const page = readFileSync("src/routes/comunidade.tsx", "utf8");
    expect(page).toContain("sem promessa de ganho");
    expect(page).toContain("ela não garante vendas");
    expect(page).not.toContain("vídeo com fala");
  });
});
