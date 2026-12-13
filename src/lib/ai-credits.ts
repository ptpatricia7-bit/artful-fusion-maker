// Launch safety budget. Keep this conservative until the owner has measured
// the real Lovable/fal.ai cost of each generation in production.
export const MONTHLY_AI_CREDITS = 80;

export const AI_CREDIT_COSTS = {
  text: 1,
  marketResearch: 3,
  image: 5,
  audio: 2,
  falVideo: 5,
} as const;

export function videoCreditCost(duration: string, resolution = "720p"): number {
  const seconds = Number.parseInt(duration, 10);
  const base = seconds <= 6 ? 15 : seconds <= 8 ? 20 : seconds <= 10 ? 25 : 35;
  return resolution === "1080p" ? Math.ceil(base * 1.5) : base;
}
