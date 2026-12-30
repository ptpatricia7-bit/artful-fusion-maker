import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  isHttpsUrl,
  materialFileName,
  validateMaterial,
  validateVideoFile,
} from "../src/lib/materiais";

const base = {
  title: "Vídeo pronto — sérum",
  product: "Sérum facial",
  hook: "Você usa sérum do jeito errado…",
  videoUrl: "",
  hasVideoFile: true,
  hasExistingVideo: false,
};

describe("Materiais prontos da Comunidade Auriluna", () => {
  it("aceita material com arquivo e apara espaços", () => {
    const clean = validateMaterial({ ...base, title: "  Vídeo pronto  " });
    expect(clean.title).toBe("Vídeo pronto");
    expect(clean.videoUrl).toBeNull();
  });
  it("aceita material só com link https", () => {
    const clean = validateMaterial({
      ...base,
      hasVideoFile: false,
      videoUrl: "https://exemplo.com/video.mp4",
    });
    expect(clean.videoUrl).toBe("https://exemplo.com/video.mp4");
  });
  it("rejeita sem vídeo, sem gancho e link não https", () => {
    expect(() => validateMaterial({ ...base, hasVideoFile: false })).toThrow();
    expect(() => validateMaterial({ ...base, hook: "   " })).toThrow();
    expect(() =>
      validateMaterial({ ...base, hasVideoFile: false, videoUrl: "http://exemplo.com/v.mp4" }),
    ).toThrow();
  });
  it("valida tipo e tamanho do arquivo de vídeo", () => {
    expect(() => validateVideoFile({ size: 1024, type: "video/mp4" })).not.toThrow();
    expect(() => validateVideoFile({ size: 1024, type: "image/png" })).toThrow();
    expect(() => validateVideoFile({ size: 201 * 1024 * 1024, type: "video/mp4" })).toThrow();
  });
  it("reconhece URL https e monta nome de arquivo seguro", () => {
    expect(isHttpsUrl("https://b4you.com.br/convite")).toBe(true);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(materialFileName("Meu Vídeo.MP4", "abc-123")).toBe("abc-123.mp4");
  });
  it("migração protege materiais, configurações e bucket com RLS", () => {
    const sql = readFileSync("drizzle/migrations/0017_materiais_prontos.sql", "utf8");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("has_role((select auth.uid()), 'admin')");
    expect(sql).toContain("'community-materials'");
    expect(sql).toContain("b4you_invite_url");
    expect(sql).not.toContain("TO anon");
    expect(sql).not.toContain("public = true");
  });
  it("página não promete ganho nem vídeo com fala", () => {
    const page = readFileSync("src/routes/comunidade_.materiais.tsx", "utf8");
    expect(page).toContain("não garante vendas");
    expect(page).toContain("Copiar gancho");
    expect(page).toContain("Baixar vídeo");
    expect(page).not.toContain("vídeo com fala");
  });
});
