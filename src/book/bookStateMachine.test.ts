import test from "node:test";
import assert from "node:assert/strict";
import { isBookLocked, reduceBookState } from "./bookStateMachine";
import type { BookState } from "./types";

test("Task 1 front opening follows center → right-slot → open-spread", () => {
  let state: BookState = "closed-front-centered";
  state = reduceBookState(state, { type: "OPEN_REQUEST" }).state;
  assert.equal(state, "moving-to-right-slot");
  state = reduceBookState(state, { type: "FRONT_SLOT_REACHED" }).state;
  assert.equal(state, "opening-front");
  state = reduceBookState(state, { type: "FRONT_OPENED" }).state;
  assert.equal(state, "open-spread");
});

test("clicking the opened front cover closes it to the right slot before recentering", () => {
  let state: BookState = "open-spread";
  state = reduceBookState(state, { type: "FRONT_CLOSE_REQUEST" }).state;
  assert.equal(state, "closing-front");
  state = reduceBookState(state, { type: "FRONT_CLOSED" }).state;
  assert.equal(state, "moving-front-to-center");
  state = reduceBookState(state, { type: "FRONT_RECENTERED" }).state;
  assert.equal(state, "closed-front-centered");
});

test("Task 1 terminal path follows back cover → left-slot → rotate → recenter", () => {
  let state: BookState = "open-spread";
  state = reduceBookState(state, { type: "BACK_COVER_REACHED" }).state;
  assert.equal(state, "closing-back");
  state = reduceBookState(state, { type: "BACK_SLOT_REACHED" }).state;
  assert.equal(state, "closed-back-left");
  state = reduceBookState(state, { type: "RESET" }).state;
  assert.equal(state, "rotating-to-right");
  state = reduceBookState(state, { type: "ROTATE_FINISHED" }).state;
  assert.equal(state, "recentering");
  state = reduceBookState(state, { type: "RECENTER_FINISHED" }).state;
  assert.equal(state, "closed-front-centered");
});

test("closed-back year tab reopens the back cover in-place before returning to open spread", () => {
  let state: BookState = "closed-back-left";
  const requested = reduceBookState(state, { type: "BACK_REOPEN_REQUEST" });
  assert.equal(requested.accepted, true);
  state = requested.state;
  assert.equal(state, "opening-back");
  assert.equal(isBookLocked(state), true);
  state = reduceBookState(state, { type: "BACK_REOPENED" }).state;
  assert.equal(state, "open-spread");
});

test("book navigation is locked during every animated transition", () => {
  assert.equal(isBookLocked("closed-front-centered"), false);
  assert.equal(isBookLocked("open-spread"), false);
  assert.equal(isBookLocked("closed-back-left"), false);
  assert.equal(isBookLocked("opening-front"), true);
  assert.equal(isBookLocked("opening-back"), true);
  assert.equal(isBookLocked("closing-front"), true);
  assert.equal(isBookLocked("moving-front-to-center"), true);
  assert.equal(isBookLocked("rotating-to-right"), true);
});
