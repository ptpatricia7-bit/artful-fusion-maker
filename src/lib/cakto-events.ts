// Shared Cakto webhook rules. Event names are matched exactly (after
// trim/lowercase) against the official catalog — never by substring, so
// `refund_requested` and `pix_expirado` cannot revoke access by accident.

export type CaktoEventAction = "activate" | "revoke" | "cancel_at_period_end" | "ignore";

const ACTIVATE_EVENTS = new Set([
  "purchase_approved",
  "subscription_renewed",
  "subscription_resumed",
  "subscription_late_recovered",
]);

const REVOKE_EVENTS = new Set(["refund", "chargeback"]);

const CANCEL_AT_PERIOD_END_EVENTS = new Set(["subscription_canceled"]);

export function classifyCaktoEvent(event: string): CaktoEventAction {
  const name = event.trim().toLowerCase();
  if (ACTIVATE_EVENTS.has(name)) return "activate";
  if (REVOKE_EVENTS.has(name)) return "revoke";
  if (CANCEL_AT_PERIOD_END_EVENTS.has(name)) return "cancel_at_period_end";
  return "ignore";
}

/** Deduplication key for one delivery: the order id (`data.id`) + event. */
export function caktoEventKey(
  providerOrderId: string | null | undefined,
  event: string,
): string | null {
  if (!providerOrderId) return null;
  return `${providerOrderId}:${event.trim().toLowerCase()}`;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Verifies a Cakto delivery. Preferred: `X-Cakto-Signature: v1=<hmac>` where
 * the digest is HMAC-SHA256 of `{timestamp}.{rawBody}`. Fallbacks kept for
 * safety during rollout: HMAC of the raw body alone, and the `secret` field
 * Cakto also sends in the body. All comparisons are timing-safe.
 */
export async function verifyCaktoDelivery(args: {
  secret: string;
  rawBody: string;
  signatureHeader: string | null | undefined;
  timestampHeader: string | null | undefined;
  bodySecret: unknown;
}): Promise<boolean> {
  const signature = args.signatureHeader ?? "";
  // The header may carry several comma-separated versions during a future
  // transition; compare the v1 entry we know and ignore the rest.
  const v1 = signature
    .split(",")
    .map((part) =>
      part
        .trim()
        .match(/^v1=([0-9a-f]{64})$/i)?.[1]
        ?.toLowerCase(),
    )
    .find(Boolean);

  if (v1) {
    const timestamp = args.timestampHeader?.trim();
    if (timestamp) {
      const expected = await hmacSha256Hex(args.secret, `${timestamp}.${args.rawBody}`);
      if (timingSafeEqual(expected, v1)) return true;
    }
    const legacy = await hmacSha256Hex(args.secret, args.rawBody);
    if (timingSafeEqual(legacy, v1)) return true;
  }

  return typeof args.bodySecret === "string" && timingSafeEqual(args.bodySecret, args.secret);
}

/** Adds whole calendar months, clamping the day (Jan 31 + 1 month -> Feb 28). */
export function addMonthsClamped(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

/**
 * End of the period granted by an activating event. Extends from the later
 * of the event time and the current paid period end, so an early renewal
 * never shortens access already paid for. Returns null for permanent
 * access (active with no period end), which must never be shortened.
 */
export function caktoPeriodEnd(args: {
  eventAt: Date;
  billingMonths: number;
  existingStatus: string | null | undefined;
  existingPeriodEnd: string | null | undefined;
}): Date | null {
  if (args.existingStatus === "active" && args.existingPeriodEnd === null) return null;
  const existingEnd = args.existingPeriodEnd ? new Date(args.existingPeriodEnd) : null;
  const base =
    existingEnd && existingEnd.getTime() > args.eventAt.getTime() ? existingEnd : args.eventAt;
  return addMonthsClamped(base, args.billingMonths);
}

/**
 * What a `subscription_canceled` event should do to the stored subscription:
 * keep access until the paid period ends (status stays `active`, the period
 * end already bounds access), never touch permanent access, and only mark
 * `cancelled` when there is no paid period left to honor.
 */
export function caktoCancellationOutcome(
  existing: { status: string; current_period_end: string | null } | null | undefined,
  now: Date,
): "keep_until_period_end" | "mark_cancelled" | "no_subscription" {
  if (!existing) return "no_subscription";
  if (existing.status === "active" && existing.current_period_end === null) {
    return "keep_until_period_end";
  }
  if (
    existing.status === "active" &&
    existing.current_period_end &&
    new Date(existing.current_period_end).getTime() > now.getTime()
  ) {
    return "keep_until_period_end";
  }
  return "mark_cancelled";
}
