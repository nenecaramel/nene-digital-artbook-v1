import test from "node:test";
import assert from "node:assert/strict";
import { createSteadyClock, MAX_FRAME_STEP_MS } from "./steadyClock";

test("steady clock follows real time at ordinary frame rates", () => {
  for (const frame of [1000 / 120, 1000 / 60, 1000 / 30]) {
    const clock = createSteadyClock();
    let now = 5_000;
    clock(now);
    let elapsed = 0;
    for (let index = 0; index < 30; index += 1) elapsed = clock((now += frame));
    assert.ok(Math.abs(elapsed - frame * 30) < 0.001);
  }
});

test("a stall advances the page by one step instead of skipping the turn", () => {
  const clock = createSteadyClock();
  clock(0);
  const before = clock(16);
  assert.equal(clock(316) - before, MAX_FRAME_STEP_MS);
  assert.equal(clock(332) - before, MAX_FRAME_STEP_MS + 16);
});
