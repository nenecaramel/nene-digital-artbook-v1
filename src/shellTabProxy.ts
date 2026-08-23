import { ASSEMBLY_TABS } from "./BookAssembly";
import {
  TAB_FIXED_PROTRUSION,
  tabSlotCenterY,
  tabVisualWidth,
} from "./book/bookTabs";

const PAGE_TOP_INSET = 8;

function createShellTabFace(
  shell: HTMLElement,
  face: "back" | "front",
): HTMLElement {
  const documentHost = shell.ownerDocument;
  const wrapper = documentHost.createElement("div");
  wrapper.className = `closed-shell__tabs closed-shell__tabs--${face}`;
  wrapper.setAttribute("aria-hidden", "true");
  wrapper.style.position = "absolute";
  wrapper.style.top = `${PAGE_TOP_INSET}px`;
  wrapper.style.right = "0";
  wrapper.style.bottom = `${PAGE_TOP_INSET}px`;
  wrapper.style.left = "0";
  wrapper.style.overflow = "visible";
  wrapper.style.pointerEvents = "none";
  wrapper.style.transformStyle = "preserve-3d";
  wrapper.style.backfaceVisibility = "hidden";
  wrapper.style.setProperty("-webkit-backface-visibility", "hidden");
  wrapper.style.transform =
    face === "back"
      ? "translateZ(var(--closed-book-half-depth))"
      : "rotateY(180deg) translateZ(var(--closed-book-half-depth))";

  for (const tab of ASSEMBLY_TABS) {
    const node = documentHost.createElement("span");
    node.className = "physical-tab closed-shell-tab";
    node.dataset.tabId = tab.id;
    node.dataset.tabKind = tab.kind;
    node.dataset.side = face === "back" ? "left" : "right";
    node.style.pointerEvents = "none";
    node.style.setProperty("--book-scale", "1");
    node.style.setProperty("--tab-center-y", `${tabSlotCenterY(tab.slotIndex)}px`);
    node.style.setProperty("--tab-protrusion", `${TAB_FIXED_PROTRUSION}px`);
    node.style.setProperty("--tab-visual-width", `${tabVisualWidth(tab.slotIndex)}px`);

    if (face === "back") {
      node.style.left =
        "calc(var(--nene-hard-cover-overhang, 28px) - var(--tab-protrusion))";
      node.style.right = "auto";
    } else {
      node.style.right =
        "calc(var(--nene-hard-cover-overhang, 28px) - var(--tab-protrusion))";
      node.style.left = "auto";
    }

    const visual = documentHost.createElement("span");
    visual.className = "physical-tab__visual";
    visual.textContent = tab.label;
    node.append(visual);
    wrapper.append(node);
  }

  return wrapper;
}

function ensureShellTabs(shell: HTMLElement): void {
  if (shell.querySelector(".closed-shell__tabs--back")) return;
  shell.append(
    createShellTabFace(shell, "back"),
    createShellTabFace(shell, "front"),
  );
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
