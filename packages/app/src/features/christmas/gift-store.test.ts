import { test } from "node:test";
import assert from "node:assert/strict";
import { lastDay, timeLeft } from "./gift-store";

test("the last day is the village's last evening, not the morning it has closed by", () => {
  // closes Dec 28 05:00 UTC, which is midnight in New York: the last day anyone can use is the 27th
  assert.equal(lastDay("2026-12-28T05:00:00.000Z", "en"), "Dec 27");
  assert.equal(lastDay(null, "en"), "");
});

test("what is left counts the days, then the clock", () => {
  const days = (d: number) => `${d}d`;
  assert.equal(timeLeft(6 * 86_400_000 + 23 * 3_600_000 + 14 * 60_000 + 5_000, days), "6d 23:14:05");
  assert.equal(timeLeft(86_400_000, days), "1d 00:00:00");
  assert.equal(timeLeft(86_400_000 - 1, days), "23:59:59", "under a day: the clock alone");
  assert.equal(timeLeft(999, days), "00:00:00");
  assert.equal(timeLeft(-5_000, days), "00:00:00", "never counts below nothing");
});
