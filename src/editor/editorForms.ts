import type {
  AnalyzeResult,
  AuthoringIntent,
  EditorState,
  SaveArtworkInput,
  SaveBlankInput,
} from "./editorApi";
import type { BookLayoutEntry } from "../book/bookModel";
import { LAYOUT_LABELS } from "./editorLabels";

// Form types and pure helpers for the editor page, kept apart from the React component.

export type EditorStatus = "loading" | "ready" | "analyzing" | "saving" | "reordering";
export type ArtworkLayout = SaveArtworkInput["layout"];
export type InsertionKind = "section-end" | "before" | "after" | "left-of" | "right-of";

export type ArtworkForm = {
  title: string;
  dateYear: string;
  dateMonth: string;
  dateDay: string;
  sectionYear: string;
  artworkId: string;
  destinationRelativePath: string;
  layout: ArtworkLayout;
  insertionKind: InsertionKind;
  insertionTarget: string;
};

export type EditArtworkForm = {
  artworkId: string;
  title: string;
  dateYear: string;
  dateMonth: string;
  dateDay: string;
  sectionYear: string;
  destinationRelativePath: string;
  layout: ArtworkLayout | "";
};

export type BlankForm = {
  sectionYear: string;
  layoutId: string;
  insertionKind: Exclude<InsertionKind, "left-of" | "right-of">;
  insertionTarget: string;
};

export const emptyArtworkForm: ArtworkForm = {
  title: "",
  dateYear: "",
  dateMonth: "",
  dateDay: "",
  sectionYear: "",
  artworkId: "",
  destinationRelativePath: "",
  layout: "full",
  insertionKind: "section-end",
  insertionTarget: "",
};

export const emptyEditArtworkForm: EditArtworkForm = {
  artworkId: "",
  title: "",
  dateYear: "",
  dateMonth: "",
  dateDay: "",
  sectionYear: "",
  destinationRelativePath: "",
  layout: "",
};

export const emptyBlankForm: BlankForm = {
  sectionYear: "",
  layoutId: "blank-page",
  insertionKind: "section-end",
  insertionTarget: "",
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function slugify(value: string): string {
  return value
    .replace(/\.[^.]+$/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "untitled-artwork";
}

export type SourceImageExtension = ".png" | ".jpg" | ".jpeg" | ".webp";

export function sourceImageExtension(fileName: string): SourceImageExtension | undefined {
  const extension = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase();
  if (extension === "png" || extension === "jpg" || extension === "jpeg" || extension === "webp") {
    return `.${extension}`;
  }
  return undefined;
}

export function authoritativeImageExtension(format: AnalyzeResult["format"]): ".png" | ".jpg" | ".webp" {
  return format === "jpg" ? ".jpg" : `.${format}`;
}

export function parseOptionalInteger(value: string, label: string): number | undefined {
  if (value.trim() === "") return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`${label}要填整数`);
  return parsed;
}

export function parseRequiredInteger(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`${label}要填整数`);
  return parsed;
}

export function layoutSupportsPairing(layout: ArtworkLayout): boolean {
  return layout === "full" || layout === "single";
}

export function layoutSupportsSinglePage(layout: BookLayoutEntry["layout"]): boolean {
  return layout === "full" || layout === "single";
}

export function makeIntent(
  kind: InsertionKind,
  target: string,
  sectionYear: number,
): AuthoringIntent {
  if (kind === "section-end") return { kind, sectionYear };
  if (kind === "before" || kind === "after") {
    if (!target) throw new Error("请选择目标版面");
    return { kind, layoutId: target, sectionYear };
  }
  if (!target) throw new Error("请选择要并排的单页");
  return { kind, siblingLayoutId: target, sectionYear };
}

export function makeBlankIntent(
  kind: BlankForm["insertionKind"],
  target: string,
  sectionYear: number,
): SaveBlankInput["intent"] {
  if (kind === "section-end") return { kind, sectionYear };
  if (!target) throw new Error("请选择目标版面");
  return { kind, layoutId: target, sectionYear };
}

export function displayDate(artwork: EditorState["artworks"][number]): string {
  const { year, month, day } = artwork.date;
  return [year, month, day].filter((part) => part !== undefined).join("-");
}

export function layoutLabel(layout: BookLayoutEntry["layout"]): string {
  return LAYOUT_LABELS[layout] ?? layout;
}

export function artworkTitle(artwork: EditorState["artworks"][number] | undefined, artworkId: string): string {
  return artwork?.title || artworkId;
}

/** True once a complete year is typed that the book does not have yet. */
export function isNewYear(state: EditorState | null, value: string): boolean {
  if (!state || !/^\d{4}$/.test(value.trim())) return false;
  return !state.years.some((section) => section.year === Number(value));
}

export function initialYear(state: EditorState): string {
  return String(state.years[0]?.year ?? "");
}

export function relativeArtworkPath(pageSrc: string | undefined): string {
  return pageSrc?.startsWith("/artworks/") ? pageSrc.slice("/artworks/".length) : pageSrc ?? "";
}

export function suggestedYearPath(path: string, sectionYear: string): string {
  if (!sectionYear.trim()) return path;
  const segments = path.split("/");
  if (segments.length >= 2 && segments[0]) {
    segments[0] = sectionYear;
    return segments.join("/");
  }
  return path ? `${sectionYear}/${path}` : "";
}

export function artworkOwners(
  state: EditorState | null,
  artworkId: string,
): Array<{ sectionYear: number; layout: BookLayoutEntry }> {
  return state?.years.flatMap((section) =>
    section.layouts.flatMap((layout) =>
      layout.items.some((item) => item.artworkId === artworkId)
        ? [{ sectionYear: section.year, layout }]
        : [],
    ),
  ) ?? [];
}

export function editableLayoutForArtwork(state: EditorState | null, artworkId: string): ArtworkLayout | undefined {
  const owners = artworkOwners(state, artworkId);
  if (owners.length !== 1 || !isSimpleEditableLayout(owners[0].layout)) return undefined;
  return owners[0].layout.layout as ArtworkLayout;
}

export function editFormFromArtwork(
  artwork: EditorState["artworks"][number],
  layout: ArtworkLayout | "",
): EditArtworkForm {
  return {
    artworkId: artwork.id,
    title: artwork.title ?? "",
    dateYear: String(artwork.date.year),
    dateMonth: artwork.date.month === undefined ? "" : String(artwork.date.month),
    dateDay: artwork.date.day === undefined ? "" : String(artwork.date.day),
    sectionYear: String(artwork.sectionYear ?? artwork.date.year),
    destinationRelativePath: relativeArtworkPath(artwork.pageSrc),
    layout,
  };
}

export function isSimpleEditableLayout(layout: BookLayoutEntry | undefined): boolean {
  return Boolean(
    layout &&
    ["full", "single", "spread-full", "spread-margin"].includes(layout.layout) &&
    layout.items.length === 1,
  );
}

export function isArtworkLayout(value: EditArtworkForm["layout"]): value is ArtworkLayout {
  return value === "full" || value === "single" || value === "spread-full" || value === "spread-margin";
}

const ASCII_SLUG = /[a-z0-9]/;

/**
 * Suggested artwork id: `YYYY-MM-DD-name` when the full date is known, otherwise `name`.
 * The name comes from the title when it has Latin letters or digits, else from the file name.
 */
export function suggestedArtworkId(args: {
  title: string;
  fileName: string;
  dateYear: string;
  dateMonth: string;
  dateDay: string;
}): string {
  const titleSlug = args.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const name = ASCII_SLUG.test(titleSlug) ? titleSlug : slugify(args.fileName);
  const year = Number(args.dateYear);
  const month = Number(args.dateMonth);
  const day = Number(args.dateDay);
  if ([year, month, day].every((value) => Number.isInteger(value) && value > 0) && args.dateMonth.trim() && args.dateDay.trim()) {
    const prefix = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return name.startsWith(prefix) ? name : `${prefix}-${name}`;
  }
  return name;
}
