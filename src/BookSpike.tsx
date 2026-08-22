import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  COVER_SLOT_CENTER_OFFSET,
  calculateBookGeometry,
  calculateTurnZoneWidthCss,
  clientPointToBookPoint,
} from "./book/bookGeometry";
import { isBookLocked, reduceBookState } from "./book/bookStateMachine";
import { createPageFlipAdapter, type FlipCorner, type PageFlipAdapter } from "./book/pageFlipAdapter";
import { TASK1_PAGES } from "./book/task1Pages";
import type { BookState } from "./book/types";

const FRONT_MOVE_MS = 420;
const FRONT_PAUSE_MS = 80;
const ROTATE_MS = 900;
const RECENTER_MS = 420;
const POINTER_DRAG_THRESHOLD = 5;

type PointerSide = "previous" | "next";
type PointerGesture = {
  active: boolean;
  pointerId: number | null;
  side: PointerSide | null;
  startX: number;
  startY: number;
  moved: boolean;
};

const EMPTY_POINTER_GESTURE: PointerGesture = {
  active: false,
  pointerId: null,
  side: null,
  startX: 0,
  startY: 0,
  moved: false,
};

function stateLabel(state: BookState): string {
  return state.replaceAll("-", " ");
}

export function BookSpike() {
  const stageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<PageFlipAdapter | null>(null);
  const timersRef = useRef<number[]>([]);
  const stateRef = useRef<BookState>("closed-front-centered");
  const engineBusyRef = useRef(false);
  const pointerGestureRef = useRef<PointerGesture>({ ...EMPTY_POINTER_GESTURE });

  const [state, setState] = useState<BookState>("closed-front-centered");
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [bookScale, setBookScale] = useState(1);
  const [shellVisible, setShellVisible] = useState(false);
  const [shellRotation, setShellRotation] = useState(0);
  const [shellRecentering, setShellRecentering] = useState(false);

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay);
    timersRef.current.push(timer);
  }, []);

  const transition = useCallback((event: Parameters<typeof reduceBookState>[1]) => {
    const next = reduceBookState(stateRef.current, event);
    if (!next.accepted) return false;
    stateRef.current = next.state;
    setState(next.state);
    return true;
  }, []);

  const navigationLocked = useCallback(() => {
    return isBookLocked(stateRef.current) || engineBusyRef.current;
  }, []);

  const resetPointerGesture = useCallback(() => {
    pointerGestureRef.current = { ...EMPTY_POINTER_GESTURE };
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
    setCurrentPageIndex(adapter.getCurrentPageIndex());

    adapter.on("flip", (event: { pageIndex: number }) => {
      setCurrentPageIndex(event.pageIndex);
      if (
        stateRef.current === "open-spread" &&
        event.pageIndex === TASK1_PAGES.length - 1
      ) {
        transition({ type: "BACK_COVER_REACHED" });
      }
    });

    adapter.on("changeState", (event: { state: string }) => {
      engineBusyRef.current = event.state !== "read";
      if (event.state !== "read") return;

      const pageIndex = adapter.getCurrentPageIndex();
      setCurrentPageIndex(pageIndex);

      if (stateRef.current === "opening-front" && pageIndex > 0) {
        transition({ type: "FRONT_OPENED" });
      } else if (stateRef.current === "closing-front" && pageIndex === 0) {
        if (transition({ type: "FRONT_CLOSED" })) {
          schedule(() => transition({ type: "FRONT_RECENTERED" }), FRONT_MOVE_MS);
        }
      } else if (
        stateRef.current === "closing-back" &&
        pageIndex === TASK1_PAGES.length - 1
      ) {
        transition({ type: "BACK_SLOT_REACHED" });
      }
    });

    return () => {
      clearTimers();
      adapter.destroy();
      adapterRef.current = null;
      engineBusyRef.current = false;
      resetPointerGesture();
    };
  }, [clearTimers, resetPointerGesture, schedule, transition]);

  const openFromFront = useCallback(() => {
    if (navigationLocked() || stateRef.current !== "closed-front-centered") return;

    clearTimers();
    transition({ type: "OPEN_REQUEST" });
    schedule(() => {
      transition({ type: "FRONT_SLOT_REACHED" });
      schedule(() => adapterRef.current?.next(), FRONT_PAUSE_MS);
    }, FRONT_MOVE_MS);
  }, [clearTimers, navigationLocked, schedule, transition]);

  const closeOpenedFront = useCallback(() => {
    const adapter = adapterRef.current;
    if (
      navigationLocked() ||
      stateRef.current !== "open-spread" ||
      !adapter ||
      adapter.getCurrentPageIndex() !== 1
    ) {
      return;
    }

    clearTimers();
    if (!transition({ type: "FRONT_CLOSE_REQUEST" })) return;
    adapter.previous("top");
  }, [clearTimers, navigationLocked, transition]);

  const handleBookKeyDown = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openFromFront();
    }
  }, [openFromFront]);

  const handleTerminalBody = useCallback(() => {
    if (navigationLocked() || stateRef.current !== "closed-back-left") return;

    clearTimers();
    if (!transition({ type: "RESET" })) return;

    setShellVisible(true);
    setShellRotation(0);
    setShellRecentering(false);

    schedule(() => setShellRotation(180), 16);
    schedule(() => {
      transition({ type: "ROTATE_FINISHED" });
      schedule(() => {
        setShellRecentering(true);
        schedule(() => {
          adapterRef.current?.turnToPage(0);
          setCurrentPageIndex(0);
          transition({ type: "RECENTER_FINISHED" });
          schedule(() => {
            setShellVisible(false);
            setShellRotation(0);
            setShellRecentering(false);
          }, 16);
        }, RECENTER_MS);
      }, FRONT_PAUSE_MS);
    }, ROTATE_MS + 16);
  }, [clearTimers, navigationLocked, schedule, transition]);

  const handlePointerDownCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (navigationLocked() || stateRef.current !== "open-spread") return;

    const host = hostRef.current;
    const adapter = adapterRef.current;
    if (!host || !adapter) return;

    const rect = host.getBoundingClientRect();
    const zoneWidth = calculateTurnZoneWidthCss(bookScale);
    let side: PointerSide | null = null;

    if (event.clientX <= rect.left + zoneWidth) side = "previous";
    else if (event.clientX >= rect.right - zoneWidth) side = "next";
    if (!side) return;

    pointerGestureRef.current = {
      active: true,
      pointerId: event.pointerId,
      side,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is an enhancement; the gesture still works while the
      // pointer remains over the book.
    }

    adapter.startPointer(clientPointToBookPoint(rect, event.clientX, event.clientY));
    event.preventDefault();
  }, [bookScale, navigationLocked]);

  const handlePointerMoveCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    if (!gesture.active || gesture.pointerId !== event.pointerId) return;

    const host = hostRef.current;
    const adapter = adapterRef.current;
    if (!host || !adapter) return;

    if (
      !gesture.moved &&
      Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >
        POINTER_DRAG_THRESHOLD
    ) {
      gesture.moved = true;
    }

    if (gesture.moved) {
      adapter.movePointer(
        clientPointToBookPoint(host.getBoundingClientRect(), event.clientX, event.clientY),
        event.pointerType === "touch",
      );
      event.preventDefault();
    }
  }, []);

  const finishPointerGesture = useCallback((event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const gesture = pointerGestureRef.current;
    if (!gesture.active || gesture.pointerId !== event.pointerId) return;

    const host = hostRef.current;
    const adapter = adapterRef.current;

    try {
      if (host && adapter) {
        if (cancelled) {
          adapter.cancelPointer();
        } else if (gesture.moved) {
          adapter.endPointer(
            clientPointToBookPoint(host.getBoundingClientRect(), event.clientX, event.clientY),
          );
        } else {
          adapter.cancelPointer();
          const rect = host.getBoundingClientRect();
          const corner: FlipCorner =
            event.clientY < rect.top + rect.height / 2 ? "top" : "bottom";
          if (gesture.side === "previous") adapter.previous(corner);
          else if (gesture.side === "next") adapter.next(corner);
        }
      }
    } finally {
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore capture cleanup on browsers that already released it.
      }
      resetPointerGesture();
      event.preventDefault();
      event.stopPropagation();
    }
  }, [resetPointerGesture]);

  const handlePointerUpCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    finishPointerGesture(event, false);
  }, [finishPointerGesture]);

  const handlePointerCancelCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    finishPointerGesture(event, true);
  }, [finishPointerGesture]);

  useEffect(() => {
    const handleWindowKeyboardNavigation = (event: WindowEventMap["keydown"]) => {
      if (navigationLocked() || stateRef.current !== "open-spread") return;

      if (event.key === "ArrowRight") {
        event.preventDefault();
        adapterRef.current?.next();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        adapterRef.current?.previous();
      }
    };

    window.addEventListener("keydown", handleWindowKeyboardNavigation);
    return () => window.removeEventListener("keydown", handleWindowKeyboardNavigation);
  }, [navigationLocked]);

  return (
    <main className="book-app" ref={stageRef}>
      <div className="book-stage" aria-label="NENE Digital Artbook Task 1 翻页技术 Spike">
        <div
          className={`book-frame book-frame--${state}`}
          data-book-state={state}
          data-book-scale={bookScale}
          style={{ transform: `translate(-50%, -50%) scale(${bookScale})` }}
        >
          <div
            className={`book-live ${shellVisible ? "book-live--hidden" : ""}`}
            ref={hostRef}
            role="application"
            aria-label="空书翻页区域，使用外侧页边或键盘方向键翻页"
            onPointerDownCapture={handlePointerDownCapture}
            onPointerMoveCapture={handlePointerMoveCapture}
            onPointerUpCapture={handlePointerUpCapture}
            onPointerCancelCapture={handlePointerCancelCapture}
          />

          {state === "closed-front-centered" && (
            <button
              className="book-cover-hit book-cover-hit--front"
              type="button"
              aria-label="打开 NENE 画册封面"
              onClick={openFromFront}
              onKeyDown={handleBookKeyDown}
            />
          )}

          {state === "open-spread" && currentPageIndex === 1 && (
            <button
              className="book-cover-hit book-cover-hit--opened-front"
              type="button"
              aria-label="合上 NENE 画册前封面"
              onClick={closeOpenedFront}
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
              className="closed-shell-track"
              aria-hidden="true"
              style={{
                transform: shellRecentering
                  ? `translateX(-${COVER_SLOT_CENTER_OFFSET}px)`
                  : "translateX(0)",
              }}
            >
              <div
                className="closed-shell"
                style={{ transform: `rotateY(${shellRotation}deg)` }}
              >
                <div className="closed-shell__face closed-shell__face--back">
                  <span>NENE</span>
                </div>
                <div className="closed-shell__face closed-shell__face--front">
                  <span>NENE</span>
                </div>
              </div>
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
