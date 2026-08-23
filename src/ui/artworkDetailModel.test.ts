import test from "node:test";
import assert from "node:assert/strict";
import {
  DETAIL_TAP_WINDOW_MS,
  createDetailTapState,
  formatArtworkDate,
  registerDetailTap,
} from "./artworkDetailModel";

test("a single artwork tap never opens Detail", () => {
  const result = registerDetailTap(createDetailTapState(), "art-a", 1000);
  assert.equal(result.openArtworkId, null);
  assert.equal(result.state.artworkId, "art-a");
  assert.equal(result.state.at, 1000);
});

test("two taps on the same artwork inside the window open Detail and reset the tap state", () => {
  const first = registerDetailTap(createDetailTapState(), "art-a", 1000);
  const second = registerDetailTap(first.state, "art-a", 1000 + DETAIL_TAP_WINDOW_MS - 1);
  assert.equal(second.openArtworkId, "art-a");
  assert.deepEqual(second.state, createDetailTapState());
});

test("different artwork or expired taps never combine into a Detail gesture", () => {
  const first = registerDetailTap(createDetailTapState(), "art-a", 1000);
  const different = registerDetailTap(first.state, "art-b", 1100);
  assert.equal(different.openArtworkId, null);
  assert.equal(different.state.artworkId, "art-b");

  const expired = registerDetailTap(different.state, "art-b", 1100 + DETAIL_TAP_WINDOW_MS + 1);
  assert.equal(expired.openArtworkId, null);
  assert.equal(expired.state.at, 1100 + DETAIL_TAP_WINDOW_MS + 1);
});

test("Artwork Detail date formatting follows available precision only", () => {
  assert.equal(formatArtworkDate({ year: 2020 }), "2020");
  assert.equal(formatArtworkDate({ year: 2020, month: 5 }), "2020.05");
  assert.equal(formatArtworkDate({ year: 2020, month: 5, day: 9 }), "2020.05.09");
});
