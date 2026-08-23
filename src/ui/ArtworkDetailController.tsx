import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BOOK_ASSEMBLY_FIXTURE } from "../book/bookAssemblyFixture";
import type { Artwork } from "../book/bookModel";
import { ArtworkDetail } from "./ArtworkDetail";
import { ARTWORK_DETAIL_REQUEST_EVENT } from "./artworkDetailModel";

type ArtworkDetailRequest = CustomEvent<{ artworkId: string }>;

export function ArtworkDetailController() {
  const artworkById = useMemo(
    () => new Map<string, Artwork>(BOOK_ASSEMBLY_FIXTURE.artworks.map((artwork) => [artwork.id, artwork])),
    [],
  );
  const [artworkId, setArtworkId] = useState<string | null>(null);
  const artworkIdRef = useRef<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    artworkIdRef.current = null;
    setArtworkId(null);
    document.body.removeAttribute("data-artwork-detail-open");
    const previous = previousFocusRef.current;
    previousFocusRef.current = null;
    window.requestAnimationFrame(() => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    });
  }, []);

  useLayoutEffect(() => {
    const handleRequest = (event: Event) => {
      const request = event as ArtworkDetailRequest;
      const requestedId = request.detail?.artworkId;
      if (!requestedId || !artworkById.has(requestedId)) return;

      previousFocusRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      artworkIdRef.current = requestedId;
      setArtworkId(requestedId);
      document.body.dataset.artworkDetailOpen = "true";
    };

    const captureKeys = (event: KeyboardEvent) => {
      if (artworkIdRef.current === null) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
        return;
      }

      if (event.key === "Tab") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeButtonRef.current?.focus({ preventScroll: true });
        return;
      }

      if (event.key.startsWith("Arrow") || event.key === "PageUp" || event.key === "PageDown") {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    window.addEventListener(ARTWORK_DETAIL_REQUEST_EVENT, handleRequest as EventListener);
    window.addEventListener("keydown", captureKeys, true);
    return () => {
      window.removeEventListener(ARTWORK_DETAIL_REQUEST_EVENT, handleRequest as EventListener);
      window.removeEventListener("keydown", captureKeys, true);
      document.body.removeAttribute("data-artwork-detail-open");
    };
  }, [artworkById, close]);

  useEffect(() => {
    if (artworkId !== null) closeButtonRef.current?.focus({ preventScroll: true });
  }, [artworkId]);

  const artwork = artworkId ? artworkById.get(artworkId) ?? null : null;
  return artwork ? (
    <ArtworkDetail artwork={artwork} onClose={close} closeButtonRef={closeButtonRef} />
  ) : null;
}
