import test from "node:test";
import assert from "node:assert/strict";
import {
  easeSpeed,
  renderBookSound,
  SOUND_SAMPLE_RATE,
  type BookSoundKind,
} from "./bookSounds";
import { createBookSoundPlayer } from "./bookSoundPlayer";

const KINDS: Array<[BookSoundKind, number]> = [
  ["page", 800], ["page", 280], ["cover", 800], ["lift", 180],
  ["rotate", 900], ["slide", 420], ["place", 420],
];

function loudest(samples: Float32Array): number {
  const window = Math.round(SOUND_SAMPLE_RATE * 0.03);
  let result = 0;
  for (let start = 0; start < samples.length; start += window) {
    let energy = 0;
    for (const value of samples.subarray(start, start + window)) energy += value * value;
    result = Math.max(result, Math.sqrt(energy / window));
  }
  return result;
}

test("every book sound is finite, unclipped and starts and ends silent", () => {
  for (const [kind, durationMs] of KINDS) {
    for (let seed = 1; seed <= 5; seed += 1) {
      const samples = renderBookSound(kind, durationMs, seed);
      assert.ok(samples.every((value) => Number.isFinite(value) && Math.abs(value) <= 0.9), kind);
      assert.equal(Math.abs(samples[0]), 0);
      assert.equal(Math.abs(samples[samples.length - 1]), 0);
      assert.ok(samples.length >= (durationMs / 1_000) * SOUND_SAMPLE_RATE - 1);
    }
  }
});

test("setting the book down is the heaviest sound and a page turn stays light", () => {
  const level = (kind: BookSoundKind, durationMs: number) => loudest(renderBookSound(kind, durationMs, 3));
  assert.ok(level("place", 420) > level("cover", 800));
  assert.ok(level("cover", 800) > level("page", 800));
  assert.ok(level("page", 800) > level("lift", 180));
});

test("a seed reproduces one sound and different seeds vary it", () => {
  assert.deepEqual(renderBookSound("page", 280, 5), renderBookSound("page", 280, 5));
  assert.notDeepEqual(renderBookSound("page", 280, 5), renderBookSound("page", 280, 6));
});

test("ease speed follows the CSS motion: fast first, resting at the end", () => {
  const speed = easeSpeed(0.2, 0.7, 0.2, 1);
  assert.ok(speed(0.1) > speed(0.5));
  assert.ok(speed(0.5) > speed(0.95));
  assert.equal(speed(1), 0);
});

test("a muted or unsupported player never throws or creates audio", () => {
  let created = 0;
  const player = createBookSoundPlayer(() => {
    created += 1;
    return null;
  });
  player.setEnabled(false);
  player.play("page", { durationMs: 800 });
  assert.equal(created, 0);
  player.setEnabled(true);
  assert.doesNotThrow(() => player.play("page", { durationMs: 800 }));
});
