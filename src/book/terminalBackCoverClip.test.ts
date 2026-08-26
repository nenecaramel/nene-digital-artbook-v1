import test from "node:test";
import assert from "node:assert/strict";
import { buildTerminalBackCoverBottomClip } from "./terminalBackCoverClip";

test("terminal back-cover clip preserves PageFlip reveal and adds only the 28px fore-edge", () => {
  const original = "polygon(100px 0px, 720px 0px, 720px 400px, 500px 960px, 100px 0px)";
  const clip = buildTerminalBackCoverBottomClip(original, 720);

  assert.match(
    clip,
    /M 100 0 L 720 0 L 720 400 L 500 960 L 100 0 Z/,
  );
  assert.match(
    clip,
    /M 720 0 L 748 0 L 748 960 L 720 960 Z/,
  );
});

test("terminal fore-edge leaves the visible END tab band unobscured", () => {
  const original = "polygon(100px 0px, 720px 0px, 720px 400px, 500px 960px, 100px 0px)";
  const clip = buildTerminalBackCoverBottomClip(
    original,
    720,
    960,
    28,
    { centerY: 300, height: 30 },
  );

  assert.match(clip, /M 720 0 L 748 0 L 748 285 L 720 285 Z/);
  assert.match(clip, /M 720 315 L 748 315 L 748 960 L 720 960 Z/);
  assert.doesNotMatch(clip, /M 720 0 L 748 0 L 748 960 L 720 960 Z/);
});

test("terminal back-cover clip leaves non-polygon PageFlip states untouched", () => {
  const original = "none";
  assert.equal(buildTerminalBackCoverBottomClip(original, 720), original);
});
