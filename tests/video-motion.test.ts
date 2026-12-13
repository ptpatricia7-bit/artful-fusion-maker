import { describe, expect, it } from "vitest";
import { validateMotion, motionPrompt, speechWordLimit, parseMotionJob, motionFailureStatus } from "../src/lib/video-motion";

const input = { pedido: "Uma apresentadora fala de frente para a câmera", roteiro: "Veja as novidades da T@arte.", duracao: "15s", formato: "9:16", resolucao: "1080p", personagem: "Voz brasileira natural" };
describe("Vídeo com movimento e fala", () => {
  it("envia a fala do usuário separada da cena e pede movimento e áudio juntos", () => {
    const prompt = motionPrompt(validateMotion(input));
    expect(prompt).toContain("The speaker says: Veja as novidades da T@arte.");
    expect(prompt).toContain("Generate the picture and speech together");
    expect(prompt).toContain("not a still image");
  });
  it("bloqueia antes da geração um roteiro que não cabe em 15 segundos", () => {
    expect(speechWordLimit("15s")).toBe(28);
    expect(() => validateMotion({ ...input, roteiro: Array(29).fill("palavra").join(" ") })).toThrow();
  });
  it("aceita exatamente o limite de fala", () => {
    expect(validateMotion({ ...input, roteiro: Array(28).fill("palavra").join(" ") }).roteiro.split(" ")).toHaveLength(28);
  });
  it("preserva qualidade e proporção escolhidas", () => {
    expect(validateMotion(input)).toMatchObject({ duracao: "15s", resolucao: "1080p", formato: "9:16" });
  });
  it("recusa imagens de formatos não suportados", () => {
    expect(() => validateMotion({ ...input, imagem: "data:image/svg+xml;base64,PHN2Zz4=" })).toThrow();
  });
  it("aceita foto JPG e pede para preservar identidade", () => {
    expect(motionPrompt(validateMotion({ ...input, imagem: "data:image/jpeg;base64,YQ==" }))).toContain("Preserve the identity");
  });
  it("recusa estado inesperado do serviço", () => {
    expect(() => parseMotionJob({ status: "made_up" })).toThrow();
  });
  it("libera um pedido definitivamente falhado sem manter bloqueio indevido", () => {
    expect(motionFailureStatus("failed")).toBe("failed");
    expect(motionFailureStatus("not_started")).toBe("failed");
  });
  it("mantém uma falha incerta em verificação para impedir geração duplicada", () => {
    expect(motionFailureStatus("unknown")).toBe("unknown");
    expect(motionFailureStatus(undefined)).toBe("unknown");
  });
});