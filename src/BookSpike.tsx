import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  COVER_SLOT_CENTER_OFFSET,
  calculateBookGeometry,
  calculateTurnZoneWidthCss,
} from "./book/bookGeometry";
import { isBookLocked, reduceBookState } from "./book/bookStateMachine";
import { createPageFlipAdapter, type PageFlipAdapter } from "./book/pageFlipAdapter";
import { TASK1_PAGES } from "./book/task1Pages";
import type { BookState } from "./book/types";

const FRONT_MOVE_MS = 420;
const FRONT_PAUSE_MS = 80;
const ROTATE_MS = 900;
const RECENTER_MS = 420;
const POINTER_DRAG_THRESHOLD = 8;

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
  const pointerGestureRef = useRef({ x: 0, y: 0, moved: false });

  const [state, setState] = useState<BookState>("closed-front-centered");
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

    adapter.on("flip", ({ pageIndex }) => {
      if (stateRef.current === "open-spread" && pageIndex === TASK1_PAGES.length - 1) {
        transition({ type: "BACK_COVER_REACHED" });
      }
    });

    adapter.on("changeState", ({ state: engineState }) => {
      engineBusyRef.current = engineState !== "read";
      if (engineState !== "read") return;

      const pageIndex = adapter.getCurrentPageIndex();
      if (stateRef.current === "opening-front" && pageIndex > 0) {
        transition({ type: "FRONT_OPENED" });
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
    };
  }, [clearTimers, transition]);

  const openFromFront = useCallback(() => {
    if (navigationLocked() || stateRef.current !== "closed-front-centered") return;

    clearTimers();
    transition({ type: "OPEN_REQUEST" });
    schedule(() => {
      transition({ type: "FRONT_SLOT_REACHED" });
      schedule(() => adapterRef.current?.next(), FRONT_PAUSE_MS);
    }, FRONT_MOVE_MS);
  }, [clearTimers, navigationLocked, schedule, transition]);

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

    // Give the shell one painted frame in exact closed-back-left geometry,
    // then rotate the whole closed book around the fixed gutter/spine.
    schedule(() => setShellRotation(180), 16);
    schedule(() => {
      transition({ type: "ROTATE_FINISHED" });
      schedule(() => {
        setShellRecentering(true);
        schedule(() => {
          adapterRef.current?.turnToPage(0);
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
    pointerGestureRef.current = {
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
  }, []);

  const handlePointerMoveCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    if (gesture.moved) return;
    if (
      Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >
      POINTER_DRAG_THRESHOLD
    ) {
      gesture.moved = true;
    }
  }, []);

  const handleLiveClickCapture = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    if (gesture.moved) {
      gesture.moved = false;
      return;
    }
    if (navigationLocked() || stateRef.current !== "open-spread") return;

    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const zoneWidth = calculateTurnZoneWidthCss(bookScale);

    if (event.clientX <= rect.left + zoneWidth) {
      event.preventDefault();
      event.stopPropagation();
      adapterRef.current?.previous();
    } else if (event.clientX >= rect.right - zoneWidth) {
      event.preventDefault();
      event.stopPropagation();
      adapterRef.current?.next();
    }
  }, [bookScale, navigationLocked]);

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
          style={{
            transform: `translate(-50%, -50%) scale(${bookScale})`,
          }}
        >
          <div
            className={`book-live ${shellVisible ? "book-live--hidden" : ""}`}
            ref={hostRef}
            role="application"
            aria-label="空书翻页区域，使用外侧页边或键盘方向键翻页"
            onPointerDownCapture={handlePointerDownCapture}
            onPointerMoveCapture={handlePointerMoveCapture}
            onClickCapture={handleLiveClickCapture}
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
