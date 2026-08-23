import type { BookState } from "./types";

export type BookEvent =
  | { type: "OPEN_REQUEST" }
  | { type: "FRONT_SLOT_REACHED" }
  | { type: "FRONT_OPENED" }
  | { type: "FRONT_CLOSE_REQUEST" }
  | { type: "FRONT_CLOSED" }
  | { type: "FRONT_RECENTERED" }
  | { type: "BACK_COVER_REACHED" }
  | { type: "BACK_SLOT_REACHED" }
  | { type: "BACK_REOPEN_REQUEST" }
  | { type: "BACK_REOPENED" }
  | { type: "ROTATE_FINISHED" }
  | { type: "RECENTER_FINISHED" }
  | { type: "RESET" };

export type TransitionResult = {
  state: BookState;
  accepted: boolean;
};

export function reduceBookState(state: BookState, event: BookEvent): TransitionResult {
  switch (`${state}:${event.type}`) {
    case "closed-front-centered:OPEN_REQUEST":
      return { state: "moving-to-right-slot", accepted: true };
    case "moving-to-right-slot:FRONT_SLOT_REACHED":
      return { state: "opening-front", accepted: true };
    case "opening-front:FRONT_OPENED":
      return { state: "open-spread", accepted: true };
    case "open-spread:FRONT_CLOSE_REQUEST":
      return { state: "closing-front", accepted: true };
    case "closing-front:FRONT_CLOSED":
      return { state: "moving-front-to-center", accepted: true };
    case "moving-front-to-center:FRONT_RECENTERED":
      return { state: "closed-front-centered", accepted: true };
    case "open-spread:BACK_COVER_REACHED":
      return { state: "closing-back", accepted: true };
    case "closing-back:BACK_SLOT_REACHED":
      return { state: "closed-back-left", accepted: true };
    case "closed-back-left:BACK_REOPEN_REQUEST":
      return { state: "opening-back", accepted: true };
    case "opening-back:BACK_REOPENED":
      return { state: "open-spread", accepted: true };
    case "closed-back-left:RESET":
      return { state: "rotating-to-right", accepted: true };
    case "rotating-to-right:ROTATE_FINISHED":
      return { state: "recentering", accepted: true };
    case "recentering:RECENTER_FINISHED":
      return { state: "closed-front-centered", accepted: true };
    case "moving-to-right-slot:RESET":
    case "opening-front:RESET":
    case "opening-back:RESET":
    case "closing-front:RESET":
    case "moving-front-to-center:RESET":
    case "open-spread:RESET":
    case "closing-back:RESET":
      return { state, accepted: false };
    default:
      return { state, accepted: false };
  }
}

export function isBookLocked(state: BookState): boolean {
  return state !== "closed-front-centered" && state !== "open-spread" && state !== "closed-back-left";
}
