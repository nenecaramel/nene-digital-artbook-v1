import test from "node:test";
import assert from "node:assert/strict";
import { buildPhysicalLeafFrameClip } from "./physicalLeafClip";

const ORIGINAL = "polygon(0px 0px, 720px 0px, 650px 480px, 0px 960px)";
const TAB = {
  side: "right" as const,
  centerY: 300,
  protrusion: 22,
  visualWidth: 54,
  visualHeight: 30,
};

test("hidden flipping tab leaves PageFlip's original paper clip untouched", () => {
  assert.equal(
    buildPhysicalLeafFrameClip(ORIGINAL, "flipping", TAB, false),
    ORIGINAL,
  );
});

test("visible flipping tab opens the full physical tab area only after handoff", () => {
  const clip = buildPhysicalLeafFrameClip(ORIGINAL, "flipping", TAB, true);
  assert.notEqual(clip, ORIGINAL);
  assert.match(clip, /M 688 285 L 742 285 L 742 315 L 688 315 Z/);
});

test("bottom page keeps protrusion-only clip independent of flipping handoff", () => {
  const clip = buildPhysicalLeafFrameClip(ORIGINAL, "bottom", TAB, false);
  assert.match(clip, /M 720 285 L 742 285 L 742 315 L 720 315 Z/);
});
