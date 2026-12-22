import { ASSEMBLY_BOOK, ASSEMBLY_TABS } from "./BookAssembly";
import {
  TAB_FIXED_PROTRUSION,
  tabSlotCenterY,
  tabVisualWidth,
  type PhysicalTab,
} from "./book/bookTabs";

const PAGE_TOP_INSET = 8;
const TAB_HEIGHT = 30;
// The closed-shell edge is 24px deep: 3px hard board + 18px paper + 3px hard board.
// Keep every tab-bearing leaf inside the 18px paper block, never on either cover face.
const PAPER_HALF_DEPTH = 9;

const canonicalPageNumbers = ASSEMBLY_BOOK.pages
  .map((page) => page.canonicalPageNumber)
  .filter((pageNumber): pageNumber is number => pageNumber !== null);
const FIRST_CANONICAL_PAGE = Math.min(...canonicalPageNumbers);
const LAST_CANONICAL_PAGE = Math.max(...canonicalPageNumbers);

export function shellTabDepth(tab: PhysicalTab): number {
  const leafMidpoint =
    (tab.rectoCanonicalPageNumber + tab.versoCanonicalPageNumber) / 2;
  const span = Math.max(1, LAST_CANONICAL_PAGE - FIRST_CANONICAL_PAGE);
  const progress = Math.min(
    1,
    Math.max(0, (leafMidpoint - FIRST_CANONICAL_PAGE) / span),
  );
  return -PAPER_HALF_DEPTH + progress * PAPER_HALF_DEPTH * 2;
}

function createTabFace(
  documentHost: Document,
  face: "verso" | "recto",
  label: string,
): HTMLElement {
  const visual = documentHost.createElement("span");
  visual.className = `physical-tab__visual closed-shell-tab-face closed-shell-tab-face--${face}`;
  visual.textContent = label;
  visual.style.position = "absolute";
  visual.style.top = "0";
  visual.style.right = "0";
  visual.style.bottom = "0";
  visual.style.left = "0";
  visual.style.display = "flex";
  visual.style.width = "100%";
  visual.style.height = `${TAB_HEIGHT}px`;
  visual.style.alignItems = "center";
  visual.style.boxSizing = "border-box";
  visual.style.padding = "0 10px";
  visual.style.pointerEvents = "none";
  visual.style.backfaceVisibility = "hidden";
  visual.style.setProperty("-webkit-backface-visibility", "hidden");

  if (face === "verso") {
    // Back-cover view: the outer tab edge is the local left edge.
    visual.style.justifyContent = "flex-start";
    visual.style.textAlign = "left";
    visual.style.transform = "none";
  } else {
    // Front-cover view after the whole shell rotates 180deg. This is the other
    // side of the same physical tab plane, not a second tab on the front cover.
    visual.style.justifyContent = "flex-end";
    visual.style.textAlign = "right";
    visual.style.transform = "rotateY(180deg)";
  }

  return visual;
}

function createShellTabLeaf(shell: HTMLElement, tab: PhysicalTab): HTMLElement {
  const documentHost = shell.ownerDocument;
  const depth = shellTabDepth(tab);
  const leaf = documentHost.createElement("span");
  leaf.className = "closed-shell-tab-leaf";
  leaf.dataset.tabId = tab.id;
  leaf.dataset.tabKind = tab.kind;
  leaf.dataset.tabTone = tab.tone;
  if (tab.year !== null) leaf.dataset.year = String(tab.year);
  leaf.dataset.rectoCanonicalPageNumber = String(tab.rectoCanonicalPageNumber);
  leaf.dataset.versoCanonicalPageNumber = String(tab.versoCanonicalPageNumber);
  leaf.dataset.shellDepth = depth.toFixed(4);
  leaf.style.position = "absolute";
  leaf.style.top = `${tabSlotCenterY(tab.slotIndex) - TAB_HEIGHT / 2}px`;
  leaf.style.left =
    "calc(var(--nene-hard-cover-overhang, 28px) - var(--tab-protrusion))";
  leaf.style.width = "var(--tab-visual-width)";
  leaf.style.height = `${TAB_HEIGHT}px`;
  leaf.style.pointerEvents = "none";
  leaf.style.transformStyle = "preserve-3d";
  leaf.style.transform = `translateZ(${depth}px)`;
  leaf.style.setProperty("--book-scale", "1");
  leaf.style.setProperty("--tab-protrusion", `${TAB_FIXED_PROTRUSION}px`);
  leaf.style.setProperty("--tab-visual-width", `${tabVisualWidth(tab.slotIndex)}px`);

  leaf.append(
    createTabFace(documentHost, "verso", tab.label),
    createTabFace(documentHost, "recto", tab.label),
  );
  return leaf;
}

function syncShellCoverTitle(shell: HTMLElement): void {
  const title = shell.querySelector<HTMLElement>(
    ".closed-shell__face--front .page-cover-title",
  );
  if (title && title.textContent !== "NENE ARTBOOK") title.textContent = "NENE ARTBOOK";
}

function ensureShellTabs(shell: HTMLElement): void {
  syncShellCoverTitle(shell);
  if (shell.querySelector(":scope > .closed-shell__tab-stack")) return;

  const stack = shell.ownerDocument.createElement("div");
  stack.className = "closed-shell__tab-stack";
  stack.setAttribute("aria-hidden", "true");
  stack.style.position = "absolute";
  stack.style.top = `${PAGE_TOP_INSET}px`;
  stack.style.right = "0";
  stack.style.bottom = `${PAGE_TOP_INSET}px`;
  stack.style.left = "0";
  stack.style.overflow = "visible";
  stack.style.pointerEvents = "none";
  stack.style.transformStyle = "preserve-3d";

  for (const tab of ASSEMBLY_TABS) {
    stack.append(createShellTabLeaf(shell, tab));
  }
  shell.append(stack);
}

export function installClosedShellTabProxy(root: HTMLElement): () => void {
  const sync = () => {
    for (const shell of root.querySelectorAll<HTMLElement>(".closed-shell")) {
      ensureShellTabs(shell);
    }
  };

  const observer = new MutationObserver(sync);
  observer.observe(root, { childList: true, subtree: true });
  sync();

  return () => observer.disconnect();
}
