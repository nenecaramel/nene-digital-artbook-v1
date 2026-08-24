import type { RefObject } from "react";
import type { Artwork } from "../book/bookModel";
import { formatArtworkDate } from "./artworkDetailModel";

type ArtworkDetailProps = {
  artwork: Artwork;
  onClose: () => void;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
};

export function ArtworkDetail({ artwork, onClose, closeButtonRef }: ArtworkDetailProps) {
  const date = formatArtworkDate(artwork.date);

  return (
    <div
      className="artwork-detail"
      role="dialog"
      aria-modal="true"
      aria-label={`Artwork detail, ${date}`}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="artwork-detail__panel"
        data-orientation={artwork.height > artwork.width ? "portrait" : "landscape"}
      >
        <button
          ref={closeButtonRef}
          className="artwork-detail__close"
          type="button"
          aria-label="Close artwork detail"
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>

        <div className="artwork-detail__image-wrap">
          <img
            className="artwork-detail__image"
            src={artwork.detailSrc}
            alt={`Artwork from ${date}`}
            draggable={false}
          />
        </div>

        <div className="artwork-detail__meta" aria-label="Artwork information">
          <span>{date}</span>
          {artwork.medium ? <span>{artwork.medium}</span> : null}
        </div>
      </div>
    </div>
  );
}
