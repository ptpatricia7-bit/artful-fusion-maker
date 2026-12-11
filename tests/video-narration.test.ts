import { describe, expect, it } from "vitest";
import { narrationDuration } from "../src/lib/video-narration";

describe("Narração completa", () => {
  it("não corta uma narração de 45 segundos para caber no vídeo de 5 segundos", () => {
    expect(narrationDuration(5, 45)).toBe(45);
  });
  it("preserva a duração quando o vídeo é maior que a fala", () => {
    expect(narrationDuration(10, 5)).toBe(10);
  });
  it("recusa duração ilegível", () => {
    expect(() => narrationDuration(5, NaN)).toThrow();
  });
});