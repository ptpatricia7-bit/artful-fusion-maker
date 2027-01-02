import { describe, expect, it } from "vitest";
import {
  SUPPORT_WHATSAPP,
  ajudantePrompt,
  ajudanteSystemPrompt,
  createRateLimiter,
  sanitizeAjudanteHistory,
} from "../src/lib/ajudante";
import { buildPainelStatus, usageMonth } from "../src/lib/painel-status";

describe("Ajudante da Auriluna", () => {
  it("prompt traz preços reais e regras de honestidade", () => {
    const prompt = ajudanteSystemPrompt();
    expect(prompt).toContain("R$ 37,99");
    expect(prompt).toContain("R$ 97,99");
    expect(prompt).toContain("80 créditos");
    expect(prompt).toContain("MESMO e-mail");
    expect(prompt).toContain("Nunca prometa ganho");
    expect(prompt).toContain("Nunca peça senha");
    expect(prompt).toContain("temporariamente indisponível");
    expect(prompt).toContain("50% no primeiro mês");
    expect(prompt).toContain("30% nos meses");
    expect(prompt).toContain("R$ 18,50");
    expect(prompt).toContain("Não existe link exclusivo");
    expect(prompt).toContain("não precisa assinar para indicar");
    expect(prompt).not.toContain("de leve");
    if (!SUPPORT_WHATSAPP) expect(prompt).toContain("canal onde você comprou");
  });

  it("valida e corta histórico e mensagem", () => {
    const messages = sanitizeAjudanteHistory({
      messages: [
        { role: "assistant", content: "oi" },
        { role: "user", content: "x".repeat(900) },
      ],
    });
    expect(messages).toHaveLength(2);
    expect(messages[1].content).toHaveLength(600);
    expect(() => sanitizeAjudanteHistory({ messages: [] })).toThrow();
    expect(() =>
      sanitizeAjudanteHistory({ messages: [{ role: "assistant", content: "oi" }] }),
    ).toThrow();
    expect(ajudantePrompt(messages)).toContain("Cliente:");
  });

  it("limite por IP bloqueia abuso e libera depois da janela", () => {
    const limiter = createRateLimiter(2, 1000);
    expect(limiter.allow("1.2.3.4", 0)).toBe(true);
    expect(limiter.allow("1.2.3.4", 100)).toBe(true);
    expect(limiter.allow("1.2.3.4", 200)).toBe(false);
    expect(limiter.allow("5.6.7.8", 200)).toBe(true);
    expect(limiter.allow("1.2.3.4", 1200)).toBe(true);
  });
});

describe("Painel: assinatura e créditos", () => {
  it("mês de uso segue America/Sao_Paulo", () => {
    expect(usageMonth(new Date("2026-12-15T12:00:00Z"))).toBe("2026-12-01");
    // 01/01 02:00 UTC ainda é 31/12 em São Paulo.
    expect(usageMonth(new Date("2027-01-01T02:00:00Z"))).toBe("2026-12-01");
  });

  it("assinante ativa vê plano, validade e créditos restantes", () => {
    const status = buildPainelStatus({
      admin: false,
      subscription: { status: "active", current_period_end: "2027-01-14T00:00:00Z" },
      planName: "Mensal",
      creditsUsed: 6,
      now: new Date("2026-12-15T12:00:00Z"),
    });
    expect(status).toMatchObject({
      ativo: true,
      plano: "Mensal",
      creditosUsados: 6,
      creditosRestantes: 74,
      creditosTotal: 80,
    });
  });

  it("sem assinatura ou vencida não mostra plano ativo; admin tem acesso total", () => {
    expect(
      buildPainelStatus({ admin: false, subscription: null, planName: null, creditsUsed: 0 }).ativo,
    ).toBe(false);
    expect(
      buildPainelStatus({
        admin: false,
        subscription: { status: "active", current_period_end: "2026-01-01T00:00:00Z" },
        planName: "Mensal",
        creditsUsed: 0,
        now: new Date("2026-12-15T12:00:00Z"),
      }).ativo,
    ).toBe(false);
    expect(
      buildPainelStatus({ admin: true, subscription: null, planName: null, creditsUsed: 0 }),
    ).toMatchObject({ admin: true, ativo: true, plano: "Administradora" });
  });
});
