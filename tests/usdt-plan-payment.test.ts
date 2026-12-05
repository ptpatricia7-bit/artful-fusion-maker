import { test, expect } from "bun:test";
import { spawnSync } from "node:child_process";

// Uses the saved public receiving configuration; no transfer or data mutation.
test("all three plans use the saved USDT wallet and BEP20 for manual payment", () => {
  const result = spawnSync("python3", ["tests/check_usdt_plan_payment.py"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  expect(result.status).toBe(0);
}, 120000);