import test from "node:test";
import assert from "node:assert/strict";
import { buildPhysicalLeafFrameClip } from "./physicalLeafClip";

const FORWARD = "polygon(0px 0px, 720px 0px, 650px 480px, 0px 960px)";
const BACK_MIRRORED = "polygon(720px 0px, 0px 0px, 70px 480px, 720px 960px)";
const RIGHT_TAB = {
  side: "right" as const,
  centerY: 300,
  protrusion: 22,
  visualWidth: 54,
  visualHeight: 30,
};
const LEFT_TAB = {
  ...RIGHT_TAB,
  side: "left" as const,
};

test("hidden flipping tab leaves PageFlip's original paper clip untouched", () => {
  assert.equal(
    buildPhysicalLeafFrameClip(FORWARD, "flipping", RIGHT_TAB, false),
    FORWARD,
  );
});

test("visible flipping tab opens the full physical tab area only after handoff", () => {
  const clip = buildPhysicalLeafFrameClip(FORWARD, "flipping", RIGHT_TAB, true);
  assert.notEqual(clip, FORWARD);
  assert.match(clip, /M 688 285 L 742 285 L 742 315 L 688 315 Z/);
});

test("bottom page keeps protrusion-only clip independent of flipping handoff", () => {
  const clip = buildPhysicalLeafFrameClip(FORWARD, "bottom", RIGHT_TAB, false);
  assert.match(clip, /M 720 285 L 742 285 L 742 315 L 720 315 Z/);
});

test("BACK mirrored paper and left tab rectangle keep the same winding so their overlap cannot cut a hole", () => {
  const clip = buildPhysicalLeafFrameClip(BACK_MIRRORED, "flipping", LEFT_TAB, true);
  // PageFlip mirrors BACK clips, reversing the paper path winding. The tab
  // rectangle must reverse with it; otherwise the in-paper overlap cancels
  // under the default non-zero fill rule and becomes a visible hole.
  assert.match(clip, /M -22 285 L -22 315 L 32 315 L 32 285 Z/);
});
