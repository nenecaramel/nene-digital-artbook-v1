import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { calculateBookGeometry, BOOK_X_LEFT_SLOT, BOOK_X_RIGHT_SLOT } from "./book/bookGeometry";
import { isBookLocked, reduceBookState } from "./book/bookStateMachine";
import { createPageFlipAdapter, type PageFlipAdapter } from "./book/pageFlipAdapter";
import { TASK1_PAGES } from "./book/task1Pages";
import type { BookState } from "./book/types";

const FRONT_MOVE_MS = 420;
const FRONT_PAUSE_MS = 80;
const TURN_MS = 800;
const ROTATE_MS = 900;
const RECENTER_MS = 420;

function stateLabel(state: BookState): string {
  return state.replaceAll("-", " ");
}

export function BookSpike() {
  const stageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<PageFlipAdapter | null>(null);
  const timersRef = useRef<number[]>([]);
  const [state, setState] = useState<BookState>("closed-front-centered");
  const [bookX, setBookX] = useState(0);
  const [bookScale, setBookScale] = useState(1);
  const [shellVisible, setShellVisible] = useState(false);
  const [shellRotation, setShellRotation] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay);
    timersRef.current.push(timer);
  }, []);

  const transition = useCallback((event: Parameters<typeof reduceBookState>[1]) => {
    setState((current) => {
      const next = reduceBookState(current, event);
      return next.accepted ? next.state : current;
    });
  }, []);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateGeometry = () => {
      const rect = stage.getBoundingClientRect();
      const geometry = calculateBookGeometry(rect.width, rect.height);
      setBookScale(geometry.bookScale);
    };

    updateGeometry();
    const observer = new ResizeObserver(updateGeometry);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const adapter = createPageFlipAdapter(host);
    adapterRef.current = adapter;
    adapter.mount(TASK1_PAGES);

    adapter.on("flip", (event: { pageIndex: number }) => {
      const pageIndex = event.pageIndex ?? adapter.getCurrentPageIndex();
      if (pageIndex >= TASK1_PAGES.length - 1) {
        transition({ type: "BACK_COVER_REACHED" });
        // In HTML mode the terminal hard page already renders as the left
        // page of a centered spread, so the cover itself is at x = -364.
        // Applying a second left-slot translation would double-shift it.
        setBookX(0);
        transition({ type: "BACK_SLOT_REACHED" });
      } else if (stateRef.current === "opening-front") {
        setBookX(0);
        transition({ type: "FRONT_OPENED" });
      }
    });

    adapter.on("changeState", () => undefined);

    return () => {
      clearTimers();
      adapter.destroy();
      adapterRef.current = null;
    };
  }, [clearTimers, schedule, transition]);

  const openFromFront = useCallback(() => {
    if (isBookLocked(state)) return;
    if (state === "closed-front-centered") {
      clearTimers();
      transition({ type: "OPEN_REQUEST" });
      setBookX(BOOK_X_RIGHT_SLOT);
      schedule(() => {
        transition({ type: "FRONT_SLOT_REACHED" });
        schedule(() => adapterRef.current?.next(), FRONT_PAUSE_MS);
      }, FRONT_MOVE_MS);
    } else if (state === "closed-back-left") {
      clearTimers();
      transition({ type: "OPEN_REQUEST" });
      schedule(() => adapterRef.current?.previous(), 0);
      schedule(() => transition({ type: "FRONT_OPENED" }), TURN_MS);
    }
  }, [clearTimers, schedule, state, transition]);

  const handleBookKeyDown = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openFromFront();
    }
  }, [openFromFront]);

  const handleTerminalBody = useCallback(() => {
    if (state !== "closed-back-left") return;
    transition({ type: "RESET" });
    setShellVisible(true);
    setShellRotation(0);
    schedule(() => setShellRotation(180), 16);
    schedule(() => {
      transition({ type: "ROTATE_FINISHED" });
      setBookX(BOOK_X_LEFT_SLOT);
      schedule(() => {
        // Reset the hidden live engine only after the shell has covered it and
        // the rotate/recenter route has finished.
        adapterRef.current?.turnToPage(0);
        setBookX(0);
        transition({ type: "RECENTER_FINISHED" });
        schedule(() => setShellVisible(false), 0);
      }, RECENTER_MS);
    }, ROTATE_MS + 16);
  }, [schedule, state, transition]);

  useEffect(() => {
    const handleWindowKeyboardNavigation = (event: WindowEventMap["keydown"]) => {
      if (isBookLocked(state)) return;
      if (event.key === "ArrowRight" && state === "open-spread") {
        event.preventDefault();
        adapterRef.current?.next();
      }
      if (event.key === "ArrowLeft" && state === "open-spread") {
        event.preventDefault();
        adapterRef.current?.previous();
      }
    };

    window.addEventListener("keydown", handleWindowKeyboardNavigation);
    return () => window.removeEventListener("keydown", handleWindowKeyboardNavigation);
  }, [state]);

  const isFront = state === "closed-front-centered" || state === "moving-to-right-slot" || state === "opening-front";
  const isBack = state === "closed-back-left" || state === "closing-back";
  const showFrontShell = !shellVisible && (state === "closed-front-centered" || state === "moving-to-right-slot");

  return (
    <main className="book-app" ref={stageRef}>
      <div className="book-stage" aria-label="NENE Digital Artbook Task 1 翻页技术 Spike">
        <div
          className={`book-frame book-frame--${state}`}
          data-book-state={state}
          data-book-scale={bookScale}
          style={{
            transform: `translate(-50%, -50%) translateX(${bookX * bookScale}px) scale(${bookScale})`,
          }}
        >
          <div className="book-shadow" aria-hidden="true" />
          <div
            className={`book-live ${isFront ? "book-live--front" : ""} ${isBack ? "book-live--back" : ""} ${showFrontShell || shellVisible ? "book-live--hidden" : ""}`}
            ref={hostRef}
            role="application"
            aria-label="空书翻页区域，使用外侧页边或键盘方向键翻页"
          />
          {showFrontShell && (
            <div className="front-shell" aria-hidden="true">
              <span className="front-shell__title">NENE</span>
            </div>
          )}
          {isFront && (
            <button
              className="book-cover-hit book-cover-hit--front"
              type="button"
              aria-label="打开 NENE 画册封面"
              onClick={openFromFront}
              onKeyDown={handleBookKeyDown}
            />
          )}
          {state === "closed-back-left" && (
            <button
              className="book-cover-hit book-cover-hit--back"
              type="button"
              aria-label="将 NENE 画册从封底翻回正面"
              onClick={handleTerminalBody}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleTerminalBody();
                }
              }}
            />
          )}
          {shellVisible && (
            <div
              className="closed-shell"
              aria-hidden="true"
              style={{ transform: `translateX(${BOOK_X_LEFT_SLOT}px) rotateY(${shellRotation}deg)` }}
            >
              <div className="closed-shell__face closed-shell__face--back">NENE</div>
              <div className="closed-shell__face closed-shell__face--front">NENE</div>
            </div>
          )}
        </div>
      </div>
      <p className="book-status" data-testid="book-status" aria-live="polite">
        {stateLabel(state)}
      </p>
    </main>
  );
}
