import type {
  BookLayoutEntry,
  BookPage,
  BookPageKind,
  BookPageRef,
  CompileCanonicalBookInput,
  CompiledBook,
  LogicalAnchor,
} from "./bookModel";

type LayoutLookup = Map<string, BookLayoutEntry>;

function structuralPage(
  id: string,
  kind: BookPageKind,
  density: "hard" | "soft",
  surface: "paper" | "kraft",
): BookPage {
  return {
    id,
    kind,
    density,
    surface,
    canonicalPageNumber: null,
    side: null,
    ref: { type: "structural" },
  };
}

export function compileCanonicalBook(input: CompileCanonicalBookInput): CompiledBook {
  const pages: BookPage[] = [
    structuralPage("front-cover-outer", "front-cover-outer", "hard", "kraft"),
    structuralPage("front-cover-inner", "front-cover-inner", "hard", "kraft"),
  ];

  let nextCanonicalPageNumber = 1;
  const pushCanonicalPage = (
    id: string,
    kind: BookPageKind,
    density: "hard" | "soft",
    surface: "paper" | "kraft",
    ref: BookPageRef,
  ): BookPage => {
    const canonicalPageNumber = nextCanonicalPageNumber++;
    const page: BookPage = {
      id,
      kind,
      density,
      surface,
      canonicalPageNumber,
      side: canonicalPageNumber % 2 === 0 ? "left" : "right",
      ref,
    };
    pages.push(page);
    return page;
  };

  pushCanonicalPage(
    "title-recto",
    "title-recto",
    "hard",
    "paper",
    { type: "structural" },
  );
  pushCanonicalPage(
    "title-verso-blank",
    "title-verso-blank",
    "hard",
    "paper",
    { type: "structural" },
  );
  pushCanonicalPage("index", "index", "soft", "paper", { type: "structural" });

  const layoutLookup: LayoutLookup = new Map();
  const yearPageNumberByYear = new Map<number, number>();

  const pushCompilerBlank = (reason: "spread-align" | "year-align" | "tail-align") => {
    const number = nextCanonicalPageNumber;
    return pushCanonicalPage(
      `compiler-blank:${reason}:${number}`,
      "compiler-blank",
      "soft",
      "paper",
      { type: "compiler-blank", reason },
    );
  };

  for (const section of input.years) {
    if (nextCanonicalPageNumber % 2 === 1) pushCompilerBlank("year-align");

    pushCanonicalPage(
      `year:${section.year}:blank`,
      "year-divider-blank",
      "soft",
      "paper",
      { type: "year-divider", year: section.year, role: "blank" },
    );
    const yearPage = pushCanonicalPage(
      `year:${section.year}`,
      "year-divider",
      "soft",
      "paper",
      { type: "year-divider", year: section.year, role: "year" },
    );
    yearPageNumberByYear.set(section.year, yearPage.canonicalPageNumber!);

    for (const layout of section.layouts) {
      layoutLookup.set(`${section.year}:${layout.id}`, layout);
      const isSpread = layout.layout === "spread-full" || layout.layout === "spread-margin";

      if (isSpread && nextCanonicalPageNumber % 2 === 1) {
        pushCompilerBlank("spread-align");
      }

      if (isSpread) {
        pushCanonicalPage(
          `layout:${section.year}:${layout.id}:left`,
          "layout",
          "soft",
          "paper",
          {
            type: "layout",
            year: section.year,
            layoutId: layout.id,
            segment: "spread-left",
          },
        );
        pushCanonicalPage(
          `layout:${section.year}:${layout.id}:right`,
          "layout",
          "soft",
          "paper",
          {
            type: "layout",
            year: section.year,
            layoutId: layout.id,
            segment: "spread-right",
          },
        );
      } else {
        pushCanonicalPage(
          `layout:${section.year}:${layout.id}`,
          "layout",
          "soft",
          "paper",
          {
            type: "layout",
            year: section.year,
            layoutId: layout.id,
            segment: "single",
          },
        );
      }
    }
  }

  if (nextCanonicalPageNumber % 2 === 1) pushCompilerBlank("tail-align");
  pushCanonicalPage(
    "final-soft-blank",
    "final-soft-blank",
    "soft",
    "paper",
    { type: "structural" },
  );

  pages.push(
    structuralPage("back-cover-inner", "back-cover-inner", "hard", "kraft"),
    structuralPage("back-cover-outer", "back-cover-outer", "hard", "kraft"),
  );

  const rawAnchors: Omit<LogicalAnchor, "bookProgress">[] = [];
  for (let enginePageIndex = 1; enginePageIndex < pages.length - 1; enginePageIndex += 2) {
    const left = pages[enginePageIndex];
    const right = pages[enginePageIndex + 1];

    if (left.id === "front-cover-inner" && right.id === "title-recto") {
      rawAnchors.push({
        id: "anchor:title",
        kind: "title",
        leftPageId: left.id,
        rightPageId: right.id,
        enginePageIndex,
        year: null,
        layoutIds: [],
        artworkIds: [],
      });
      continue;
    }

    if (right.kind === "index") {
      rawAnchors.push({
        id: "anchor:index",
        kind: "index",
        leftPageId: left.id,
        rightPageId: right.id,
        enginePageIndex,
        year: null,
        layoutIds: [],
        artworkIds: [],
      });
      continue;
    }

    if (
      left.kind === "year-divider-blank" &&
      right.kind === "year-divider" &&
      right.ref.type === "year-divider"
    ) {
      rawAnchors.push({
        id: `anchor:year:${right.ref.year}`,
        kind: "year-divider",
        leftPageId: left.id,
        rightPageId: right.id,
        enginePageIndex,
        year: right.ref.year,
        layoutIds: [],
        artworkIds: [],
      });
      continue;
    }

    if (left.kind === "final-soft-blank" && right.kind === "back-cover-inner") {
      rawAnchors.push({
        id: "anchor:tail",
        kind: "tail",
        leftPageId: left.id,
        rightPageId: right.id,
        enginePageIndex,
        year: null,
        layoutIds: [],
        artworkIds: [],
      });
      continue;
    }

    const layoutRefs = [left.ref, right.ref].filter(
      (ref): ref is Extract<BookPageRef, { type: "layout" }> => ref.type === "layout",
    );
    if (layoutRefs.length > 0) {
      const layoutIds = [...new Set(layoutRefs.map((ref) => ref.layoutId))];
      const years = [...new Set(layoutRefs.map((ref) => ref.year))];
      const artworkIds = layoutIds.flatMap((layoutId) => {
        const year = layoutRefs.find((ref) => ref.layoutId === layoutId)!.year;
        return layoutLookup.get(`${year}:${layoutId}`)?.items.map((item) => item.artworkId) ?? [];
      });

      rawAnchors.push({
        id: `anchor:content:${enginePageIndex}`,
        kind: "content",
        leftPageId: left.id,
        rightPageId: right.id,
        enginePageIndex,
        year: years[0] ?? null,
        layoutIds,
        artworkIds: [...new Set(artworkIds)],
      });
    }
  }

  const progressDivisor = Math.max(1, rawAnchors.length - 1);
  const anchors: LogicalAnchor[] = rawAnchors.map((anchor, index) => ({
    ...anchor,
    bookProgress: index / progressDivisor,
  }));

  const pageIndexById = Object.fromEntries(pages.map((page, index) => [page.id, index]));
  const anchorById = Object.fromEntries(anchors.map((anchor) => [anchor.id, anchor]));
  const yearToAnchorId = Object.fromEntries(
    anchors
      .filter((anchor) => anchor.kind === "year-divider" && anchor.year !== null)
      .map((anchor) => [String(anchor.year), anchor.id]),
  );
  const artworkToAnchorId = Object.fromEntries(
    anchors.flatMap((anchor) => anchor.artworkIds.map((artworkId) => [artworkId, anchor.id])),
  );
  const indexEntries = input.years.map((section) => ({
    year: section.year,
    canonicalPageNumber: yearPageNumberByYear.get(section.year)!,
    anchorId: yearToAnchorId[String(section.year)],
  }));

  const firstYear = input.years[0]?.year ?? 0;
  const lastYear = input.years.at(-1)?.year ?? firstYear;

  return {
    pages,
    anchors,
    indexEntries,
    yearRange: { start: firstYear, end: lastYear },
    pageIndexById,
    anchorById,
    yearToAnchorId,
    artworkToAnchorId,
  };
}
