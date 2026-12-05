import { test, expect } from "bun:test";
import { spawnSync } from "node:child_process";

// Requires a temporary signed-in admin session from lovable auth-session.
// The browser test restores receiving details even when an assertion fails.
test("USDT BEP20 persists through the admin panel without changing Pix", () => {
  const result = spawnSync("python3", ["tests/check_usdt_payment_settings.py"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  expect(result.status).toBe(0);
}, 120000);