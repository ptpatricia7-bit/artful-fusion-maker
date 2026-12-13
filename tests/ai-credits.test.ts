import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AI_CREDIT_COSTS, MONTHLY_AI_CREDITS, videoCreditCost } from "../src/lib/ai-credits";

describe("Créditos mensais de IA", () => {
  it("mantém um orçamento mensal finito para o lançamento", () => {
    expect(MONTHLY_AI_CREDITS).toBe(80);
    expect(AI_CREDIT_COSTS).toEqual({
      text: 1,
      marketResearch: 3,
      image: 5,
      audio: 2,
      falVideo: 5,
    });
  });

  it("cobra mais por vídeos longos e em 1080p", () => {
    expect(videoCreditCost("5s", "720p")).toBe(15);
    expect(videoCreditCost("8s", "720p")).toBe(20);
    expect(videoCreditCost("15s", "720p")).toBe(35);
    expect(videoCreditCost("15s", "1080p")).toBe(53);
  });

  it("reserva acesso e créditos no banco antes das chamadas pagas", () => {
    const migration = readFileSync(
      new URL("../drizzle/migrations/0014_ai_access_and_monthly_credits.sql", import.meta.url),
      "utf8",
    );
    expect(migration).toContain("has_active_tarte_access");
    expect(migration).toContain("reserve_ai_credits");
    expect(migration).toContain("reserve_fal_video_with_credits");
    expect(migration).toContain("REVOKE ALL ON FUNCTION public.reserve_ai_credits");
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.reserve_ai_credits");
    expect(migration).toContain("TO service_role");
  });
});
