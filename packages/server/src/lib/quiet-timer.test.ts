import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { isWaitingQuiet, runWhenQuiet } from "./quiet-timer.js";

test("a burst of requests for one key runs once, after the last one", async () => {
  let runs = 0;
  for (let i = 0; i < 10; i++) {
    runWhenQuiet("session-a", 40, () => { runs++; });
    await delay(5);
  }
  assert.equal(runs, 0, "nothing runs while changes keep coming");
  assert.equal(isWaitingQuiet("session-a"), true);
  await delay(80);
  assert.equal(runs, 1);
  assert.equal(isWaitingQuiet("session-a"), false);
});

test("different keys wait on their own, and a failing run does not throw", async () => {
  const ran: string[] = [];
  runWhenQuiet("session-b", 10, () => { ran.push("b"); });
  runWhenQuiet("session-c", 10, async () => { ran.push("c"); throw new Error("provider down"); });
  await delay(50);
  assert.deepEqual(ran.sort(), ["b", "c"]);
});
