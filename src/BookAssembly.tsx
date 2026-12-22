import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  COVER_SLOT_CENTER_OFFSET,
  calculateBookGeometry,
  calculateTurnZoneWidthCss,
  clientPointToBookPoint,
} from "./book/bookGeometry";
import { BOOK_ASSEMBLY_FIXTURE } from "./book/bookAssemblyFixture";
import { compileCanonicalBook } from "./book/bookCompiler";
import type { CompiledBook, LogicalAnchor } from "./book/bookModel";
import {
  activeYearForAnchor,
  planAnchorJump,
  targetAnchorForTab,
  type AnchorJumpDirection,
} from "./book/bookNavigation";
import { buildCanonicalPageDescriptors } from "./book/bookPageRenderer";
import { isBookLocked, reduceBookState } from "./book/bookStateMachine";
import { derivePhysicalTabs, type PhysicalTab } from "./book/bookTabs";
import {
  createPhysicalTabsView,
  type PhysicalTabsView,
} from "./book/bookTabsView";
import { paperStackThickness } from "./book/paperStack";
import { createPageFlipAdapter, type FlipCorner, type PageFlipAdapter } from "./book/pageFlipAdapter";
import type { BookState } from "./book/types";
import { bookSounds } from "./sound/bookSoundPlayer";

const FRONT_MOVE_MS = 420;
const FRONT_PAUSE_MS = 80;
const ROTATE_MS = 900;
const RECENTER_MS = 420;
const POINTER_DRAG_THRESHOLD = 5;
const DEFAULT_TURN_MS = 800;
// A released drag only has part of the turn left to travel.
const RELEASED_TURN_MS = 420;
const LIFT_MS = 180;
const PLACE_MS = 420;
// The book stays lifted through the rotation and the move back to center. It
// only settles when the flat live book replaces the raised shell, one frame
// after recentering. The sound opens with 35ms of air before its knock.
const SHELL_SETTLE_MS = 16;
const PLACE_LEAD_MS = 35;

type PointerSide = "previous" | "next";
type PointerGesture = {
  active: boolean;
  pointerId: number | null;
  side: PointerSide | null;
  startX: number;
  startY: number;
  moved: boolean;
};

type AnchorJumpSequence = {
  direction: AnchorJumpDirection;
  remaining: number;
  targetAnchorId: string;
  targetEnginePageIndex: number;
};

const EMPTY_POINTER_GESTURE: PointerGesture = {
  active: false,
  pointerId: null,
  side: null,
  startX: 0,
  startY: 0,
  moved: false,
};

export const ASSEMBLY_BOOK = compileCanonicalBook(BOOK_ASSEMBLY_FIXTURE);
export const ASSEMBLY_PAGE_DESCRIPTORS = buildCanonicalPageDescriptors(
  ASSEMBLY_BOOK,
  BOOK_ASSEMBLY_FIXTURE,
);
export const ASSEMBLY_TABS = derivePhysicalTabs(ASSEMBLY_BOOK);

export function currentAnchorForEnginePageIndex(
  book: CompiledBook,
  enginePageIndex: number,
): LogicalAnchor | null {
  return book.anchors.find((anchor) => anchor.enginePageIndex === enginePageIndex) ?? null;
}

export const TURN_HINT = "Click or drag a page edge to turn · Click a tab to jump";
export const RETURN_HINT = "Click to return to the cover";

/** Only the first stable spread and the closed back cover explain themselves. */
export function hintForBook(state: BookState, currentPageIndex: number): string | null {
  if (state === "open-spread" && currentPageIndex === 1) return TURN_HINT;
  if (state === "closed-back-left") return RETURN_HINT;
  return null;
}

const JUMP_TURN_MS = 280;

/** Everything the book can play, in the order a reader first meets it. */
export const BOOK_SOUND_SET = [
  ["slide", FRONT_MOVE_MS],
  ["cover", DEFAULT_TURN_MS],
  ["page", DEFAULT_TURN_MS],
  ["page", JUMP_TURN_MS],
  ["lift", LIFT_MS],
  ["page", RELEASED_TURN_MS],
  ["rotate", ROTATE_MS],
  ["place", PLACE_MS],
] as const;

function playTurn(adapter: PageFlipAdapter, durationMs: number) {
  const leaf = adapter.getTurningLeaf();
  if (!leaf) return;
  bookSounds.play(leaf.isCover ? "cover" : "page", {
    durationMs,
    pan: leaf.direction === "next" ? [1, -1] : [-1, 1],
    // A tab jump riffles through many leaves; each one steps back a little.
    gain: durationMs < RELEASED_TURN_MS ? 0.7 : 1,
  });
}

export function BookAssembly() {
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<PageFlipAdapter | null>(null);
  const tabsViewRef = useRef<PhysicalTabsView | null>(null);
  const timersRef = useRef<number[]>([]);
  const stateRef = useRef<BookState>("closed-front-centered");
  const engineBusyRef = useRef(false);
  const navigationSequenceRef = useRef(false);
  const pendingTargetAnchorIdRef = useRef<string | null>(null);
  const anchorJumpRef = useRef<AnchorJumpSequence | null>(null);
  const pointerGestureRef = useRef<PointerGesture>({ ...EMPTY_POINTER_GESTURE });
  const tabActivateRef = useRef<(tab: PhysicalTab) => void>(() => undefined);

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
    return isBookLocked(stateRef.current) || engineBusyRef.current || navigationSequenceRef.current;
  }, []);

  const resetPointerGesture = useCallback(() => {
    pointerGestureRef.current = { ...EMPTY_POINTER_GESTURE };
  }, []);

  const finishNavigationSequence = useCallback(() => {
    adapterRef.current?.setFlippingTime(DEFAULT_TURN_MS);
    navigationSequenceRef.current = false;
    pendingTargetAnchorIdRef.current = null;
    anchorJumpRef.current = null;
  }, []);

  const beginAnchorJump = useCallback((targetAnchorId: string, sourcePageIndex?: number) => {
    const adapter = adapterRef.current;
    const targetAnchor = ASSEMBLY_BOOK.anchorById[targetAnchorId];
    if (!adapter || !targetAnchor) {
      finishNavigationSequence();
      return;
    }

    const currentAnchor = currentAnchorForEnginePageIndex(
      ASSEMBLY_BOOK,
      sourcePageIndex ?? adapter.getCurrentPageIndex(),
    );
    if (!currentAnchor) {
      finishNavigationSequence();
      return;
    }
    if (currentAnchor.id === targetAnchor.id) {
      finishNavigationSequence();
      return;
    }

    const plan = planAnchorJump(currentAnchor, targetAnchor, ASSEMBLY_BOOK.anchors);
    adapter.setFlippingTime(plan.turnMs);
    anchorJumpRef.current = {
      direction: plan.direction,
      remaining: plan.turns,
      targetAnchorId: plan.targetAnchorId,
      targetEnginePageIndex: plan.targetEnginePageIndex,
    };

    if (plan.direction === "next") adapter.next();
    else adapter.previous();
  }, [finishNavigationSequence]);

  const advanceAnchorJump = useCallback((settledPageIndex: number) => {
    const sequence = anchorJumpRef.current;
    const adapter = adapterRef.current;
    if (!sequence || !adapter) return;

    if (settledPageIndex === sequence.targetEnginePageIndex) {
      finishNavigationSequence();
      return;
    }

    sequence.remaining -= 1;
    if (sequence.remaining <= 0) {
      // Never hide a navigation mismatch with a teleport. If PageFlip ever
      // stops on an unexpected spread, release the lock and leave the real
      // physical state visible so the failure can be diagnosed.
      finishNavigationSequence();
      return;
    }

    schedule(() => {
      if (sequence.direction === "next") adapter.next();
      else adapter.previous();
    }, 0);
  }, [finishNavigationSequence, schedule]);

  const startFrontOpening = useCallback((targetAnchorId: string | null) => {
    clearTimers();
    if (targetAnchorId !== null) {
      navigationSequenceRef.current = true;
      pendingTargetAnchorIdRef.current = targetAnchorId;
    }
    if (!transition({ type: "OPEN_REQUEST" })) {
      if (targetAnchorId !== null) finishNavigationSequence();
      return;
    }
    bookSounds.play("slide", { durationMs: FRONT_MOVE_MS, pan: [0, 1] });
    schedule(() => {
      transition({ type: "FRONT_SLOT_REACHED" });
      schedule(() => adapterRef.current?.next(), FRONT_PAUSE_MS);
    }, FRONT_MOVE_MS);
  }, [clearTimers, finishNavigationSequence, schedule, transition]);

  const openFromFront = useCallback(() => {
    if (navigationLocked() || stateRef.current !== "closed-front-centered") return;
    startFrontOpening(null);
  }, [navigationLocked, startFrontOpening]);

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

  const handlePhysicalTab = useCallback((tab: PhysicalTab) => {
    if (navigationLocked()) return;

    const targetAnchor = targetAnchorForTab(ASSEMBLY_BOOK, tab);

    if (stateRef.current === "closed-front-centered") {
      startFrontOpening(targetAnchor.id);
      return;
    }

    if (stateRef.current === "closed-back-left") {
      clearTimers();
      navigationSequenceRef.current = true;
      pendingTargetAnchorIdRef.current = targetAnchor.id;
      if (!transition({ type: "OPEN_REQUEST" })) {
        finishNavigationSequence();
        return;
      }
      adapterRef.current?.previous("top");
      return;
    }

    if (stateRef.current === "open-spread") {
      navigationSequenceRef.current = true;
      pendingTargetAnchorIdRef.current = targetAnchor.id;
      beginAnchorJump(targetAnchor.id);
    }
  }, [beginAnchorJump, clearTimers, finishNavigationSequence, navigationLocked, startFrontOpening, transition]);

  tabActivateRef.current = handlePhysicalTab;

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
    const frame = frameRef.current;
    if (!host || !frame) return;

    const adapter = createPageFlipAdapter(host);
    adapterRef.current = adapter;
    adapter.mount(ASSEMBLY_PAGE_DESCRIPTORS);
    setCurrentPageIndex(adapter.getCurrentPageIndex());

    const tabsView = createPhysicalTabsView(
      host,
      ASSEMBLY_BOOK,
      ASSEMBLY_TABS,
      (tab) => tabActivateRef.current(tab),
      frame,
    );
    tabsViewRef.current = tabsView;

    adapter.on("flip", (event: { pageIndex: number }) => {
      setCurrentPageIndex(event.pageIndex);
      if (
        stateRef.current === "open-spread" &&
        !navigationSequenceRef.current &&
        event.pageIndex === ASSEMBLY_PAGE_DESCRIPTORS.length - 1
      ) {
        transition({ type: "BACK_COVER_REACHED" });
      }
    });

    adapter.on("changeState", (event: { state: string }) => {
      engineBusyRef.current = event.state !== "read";
      if (event.state === "flipping") playTurn(adapter, adapter.getFlippingTime());
      else if (event.state === "user_fold") bookSounds.play("lift", { durationMs: LIFT_MS });
      if (event.state !== "read") return;

      const pageIndex = adapter.getCurrentPageIndex();
      setCurrentPageIndex(pageIndex);

      if (stateRef.current === "opening-front" && pageIndex > 0) {
        if (transition({ type: "FRONT_OPENED" })) {
          const targetAnchorId = pendingTargetAnchorIdRef.current;
          if (targetAnchorId !== null) {
            schedule(() => beginAnchorJump(targetAnchorId, pageIndex), 0);
          }
        }
      } else if (
        stateRef.current === "opening-back" &&
        pageIndex < ASSEMBLY_PAGE_DESCRIPTORS.length - 1
      ) {
        if (transition({ type: "BACK_OPENED" })) {
          const targetAnchorId = pendingTargetAnchorIdRef.current;
          if (targetAnchorId !== null) {
            schedule(() => beginAnchorJump(targetAnchorId, pageIndex), 0);
          }
        }
      } else if (stateRef.current === "closing-front" && pageIndex === 0) {
        if (transition({ type: "FRONT_CLOSED" })) {
          bookSounds.play("slide", { durationMs: FRONT_MOVE_MS, pan: [1, 0] });
          schedule(() => transition({ type: "FRONT_RECENTERED" }), FRONT_MOVE_MS);
        }
      } else if (
        stateRef.current === "closing-back" &&
        pageIndex === ASSEMBLY_PAGE_DESCRIPTORS.length - 1
      ) {
        transition({ type: "BACK_SLOT_REACHED" });
      } else if (stateRef.current === "open-spread" && anchorJumpRef.current) {
        advanceAnchorJump(pageIndex);
      }
    });

    return () => {
      clearTimers();
      tabsView.destroy();
      tabsViewRef.current = null;
      adapter.destroy();
      adapterRef.current = null;
      engineBusyRef.current = false;
      navigationSequenceRef.current = false;
      pendingTargetAnchorIdRef.current = null;
      anchorJumpRef.current = null;
      resetPointerGesture();
    };
  }, [advanceAnchorJump, beginAnchorJump, clearTimers, resetPointerGesture, schedule, transition]);

  const currentAnchor = currentAnchorForEnginePageIndex(ASSEMBLY_BOOK, currentPageIndex);
  const activeYear = activeYearForAnchor(currentAnchor, state);
  const progress = state === "closed-back-left" || state === "opening-back"
    ? 1
    : state === "closed-front-centered"
      ? 0
      : currentAnchor?.bookProgress ?? 0;
  const stack = paperStackThickness(progress);
  const hint = hintForBook(state, currentPageIndex);

  useEffect(() => {
    tabsViewRef.current?.sync({
      state,
      currentPageIndex,
      activeYear,
      bookScale,
    });
  }, [activeYear, bookScale, currentPageIndex, state]);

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

    schedule(() => {
      setShellRotation(180);
      bookSounds.play("rotate", { durationMs: ROTATE_MS, pan: [-1, 1] });
    }, 16);
    schedule(() => {
      transition({ type: "ROTATE_FINISHED" });
      schedule(() => {
        setShellRecentering(true);
        bookSounds.play("slide", { durationMs: RECENTER_MS, pan: [1, 0] });
        schedule(
          () => bookSounds.play("place", { durationMs: PLACE_MS }),
          RECENTER_MS + SHELL_SETTLE_MS - PLACE_LEAD_MS,
        );
        schedule(() => {
          adapterRef.current?.turnToPage(0);
          setCurrentPageIndex(0);
          transition({ type: "RECENTER_FINISHED" });
          schedule(() => {
            setShellVisible(false);
            setShellRotation(0);
            setShellRecentering(false);
          }, SHELL_SETTLE_MS);
        }, RECENTER_MS);
      }, FRONT_PAUSE_MS);
    }, ROTATE_MS + 16);
  }, [clearTimers, navigationLocked, schedule, transition]);

  const handlePointerDownCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      event.target instanceof Element &&
      event.target.closest(".physical-tab")
    ) {
      return;
    }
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
      // Pointer capture is an enhancement only.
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
          playTurn(adapter, RELEASED_TURN_MS);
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
        if (adapterRef.current?.getCurrentPageIndex() === 1) closeOpenedFront();
        else adapterRef.current?.previous();
      }
    };

    window.addEventListener("keydown", handleWindowKeyboardNavigation);
    return () => window.removeEventListener("keydown", handleWindowKeyboardNavigation);
  }, [closeOpenedFront, navigationLocked]);

  const frameStyle = {
    transform: `translate(-50%, -50%) scale(${bookScale})`,
    "--book-scale": bookScale,
  } as CSSProperties;

  return (
    <main className="book-app" ref={stageRef}>
      <div className="book-stage" aria-label="NENE Digital Artbook">
        <div
          ref={frameRef}
          className={`book-frame book-frame--${state}`}
          data-book-state={state}
          data-book-scale={bookScale}
          data-anchor-id={currentAnchor?.id ?? ""}
          data-book-progress={progress}
          style={frameStyle}
        >
          <div
            className="paper-stack paper-stack--left"
            aria-hidden="true"
            style={{ "--stack-thickness": `${stack.left}px` } as CSSProperties}
          />
          <div
            className="paper-stack paper-stack--right"
            aria-hidden="true"
            style={{ "--stack-thickness": `${stack.right}px` } as CSSProperties}
          />

          <div
            className={`book-live ${shellVisible ? "book-live--hidden" : ""}`}
            ref={hostRef}
            role="application"
            aria-label="NENE 画册，使用外侧页边或键盘方向键翻页"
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
                data-turning={shellRotation > 0}
                style={{ transform: `rotateY(${shellRotation}deg)` }}
              >
                <div className="closed-shell__face closed-shell__face--back">
                  <span className="page-cover-mark">NENE</span>
                </div>
                <div className="closed-shell__face closed-shell__face--front">
                  <span className="page-cover-title">NENE</span>
                  <span className="page-cover-years">
                    {ASSEMBLY_BOOK.yearRange.start}—{ASSEMBLY_BOOK.yearRange.end}
                  </span>
                  <span
                    className="page-cover-sticker-placeholder"
                    data-placeholder="sticker"
                    aria-hidden="true"
                  >
                    N
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {hint && (
        <p key={hint} className="book-hint" lang="en">{hint}</p>
      )}
      <span className="sr-only" aria-live="polite">
        {currentAnchor?.id ?? state}
      </span>
    </main>
  );
}
