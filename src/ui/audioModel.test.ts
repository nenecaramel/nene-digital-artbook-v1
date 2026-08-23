import test from "node:test";
import assert from "node:assert/strict";
import {
  SOFT_VOLUME,
  createAudioState,
  reduceAudioState,
} from "./audioModel";

test("Task 8 audio defaults to enabled intent at the frozen soft volume without autoplay", () => {
  const state = createAudioState(false);
  assert.equal(SOFT_VOLUME, 0.12);
  assert.deepEqual(state, {
    enabled: true,
    sourceAvailable: false,
    userGestureSeen: false,
    initialized: false,
    volume: 0.12,
  });
});

test("audio cannot initialize before a real user gesture and does not fabricate a source", () => {
  const withSource = reduceAudioState(createAudioState(false), {
    type: "SOURCE_CHANGED",
    available: true,
  });
  assert.equal(withSource.initialized, false);

  const unlocked = reduceAudioState(withSource, { type: "USER_GESTURE" });
  assert.equal(unlocked.userGestureSeen, true);
  assert.equal(unlocked.initialized, true);
  assert.deepEqual(reduceAudioState(unlocked, { type: "USER_GESTURE" }), unlocked);

  const noSource = reduceAudioState(createAudioState(false), { type: "USER_GESTURE" });
  assert.equal(noSource.userGestureSeen, true);
  assert.equal(noSource.initialized, false);
});

test("speaker toggling changes only sound intent and can initialize later when source becomes available", () => {
  let state = reduceAudioState(createAudioState(false), { type: "USER_GESTURE" });
  state = reduceAudioState(state, { type: "TOGGLE" });
  assert.equal(state.enabled, false);
  assert.equal(state.initialized, false);

  state = reduceAudioState(state, { type: "SOURCE_CHANGED", available: true });
  assert.equal(state.initialized, false);

  state = reduceAudioState(state, { type: "TOGGLE" });
  assert.equal(state.enabled, true);
  assert.equal(state.initialized, true);
});
