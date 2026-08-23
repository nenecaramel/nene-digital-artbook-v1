import type { ArtworkDate } from "../book/bookModel";

export const DETAIL_TAP_WINDOW_MS = 340;
export const ARTWORK_DETAIL_REQUEST_EVENT = "nene:artwork-detail-request";

export type DetailTapState = {
  artworkId: string | null;
  at: number | null;
};

export type DetailTapResult = {
  state: DetailTapState;
  openArtworkId: string | null;
};

export function createDetailTapState(): DetailTapState {
  return { artworkId: null, at: null };
}

export function registerDetailTap(
  state: DetailTapState,
  artworkId: string,
  at: number,
): DetailTapResult {
  const isSameArtwork = state.artworkId === artworkId;
  const insideWindow = state.at !== null && at - state.at >= 0 && at - state.at <= DETAIL_TAP_WINDOW_MS;

  if (isSameArtwork && insideWindow) {
    return {
      state: createDetailTapState(),
      openArtworkId: artworkId,
    };
  }

  return {
    state: { artworkId, at },
    openArtworkId: null,
  };
}

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatArtworkDate(date: ArtworkDate): string {
  if (date.day !== undefined && date.month !== undefined) {
    return `${date.year}.${twoDigits(date.month)}.${twoDigits(date.day)}`;
  }
  if (date.month !== undefined) return `${date.year}.${twoDigits(date.month)}`;
  return String(date.year);
}
