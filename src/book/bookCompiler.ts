import type {
  Artwork,
  ArtworkPlacement,
  BookLayoutEntry,
  BookPage,
  BookPageKind,
  BookPageRef,
  CompileCanonicalBookInput,
  CompiledBook,
  LogicalAnchor,
} from "./bookModel";

type LayoutLookup = Map<string, BookLayoutEntry>;

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

function assertNormalizedRect(
  rect: Pick<ArtworkPlacement, "x" | "y" | "width" | "height">,
  label: string,
): void {
  const values = [rect.x, rect.y, rect.width, rect.height];
  if (
    values.some((value) => !isFiniteNumber(value)) ||
    rect.x < 0 ||
    rect.y < 0 ||
    rect.width <= 0 ||
    rect.height <= 0 ||
    rect.x + rect.width > 1 ||
    rect.y + rect.height > 1
  ) {
    throw new Error(`${label} placement bounds must stay inside normalized 0..1 coordinates`);
  }
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function validateArtwork(artwork: Artwork): void {
  if (!Number.isInteger(artwork.date.year)) {
    throw new Error(`Artwork ${artwork.id} has an invalid date year`);
  }

  const { month, day } = artwork.date;
  if (month !== undefined && (!Number.isInteger(month) || month < 1 || month > 12)) {
    throw new Error(`Artwork ${artwork.id} has an invalid date month`);
  }
  if (day !== undefined) {
    if (month === undefined) {
      throw new Error(`Artwork ${artwork.id} has an invalid date precision: day requires month`);
    }
    if (!Number.isInteger(day) || day < 1 || day > daysInMonth(artwork.date.year, month)) {
      throw new Error(`Artwork ${artwork.id} has an invalid date day`);
    }
  }

  if (artwork.crop) {
    const { x, y, width, height } = artwork.crop;
    if (
      [x, y, width, height].some((value) => !isFiniteNumber(value)) ||
      x < 0 ||
      y < 0 ||
      width <= 0 ||
      height <= 0 ||
      x + width > 1 ||
      y + height > 1
    ) {
      throw new Error(`Artwork ${artwork.id} has an invalid normalized crop`);
    }
  }
}

function expectedArtworkCount(layout: BookLayoutEntry): boolean {
  switch (layout.layout) {
    case "single":
    case "full":
    case "spread-full":
    case "spread-margin":
      return layout.items.length === 1;
    case "feature-pair":
      return layout.items.length === 2;
    case "collage":
      return layout.items.length >= 2 && layout.items.length <= 5;
    case "blank":
      return layout.items.length <= 1;
  }
}

function validateInput(input: CompileCanonicalBookInput): void {
  const artworkById = new Map<string, Artwork>();
  for (const artwork of input.artworks) {
    validateArtwork(artwork);
    if (artworkById.has(artwork.id)) {
      throw new Error(`Duplicate artwork id: ${artwork.id}`);
    }
    artworkById.set(artwork.id, artwork);
  }

  for (let index = 1; index < input.years.length; index += 1) {
    if (input.years[index].year <= input.years[index - 1].year) {
      throw new Error("YearSection years must be unique and strictly increasing");
    }
  }

  const usedArtworkIds = new Set<string>();
  for (const section of input.years) {
    const layoutIds = new Set<string>();
    for (const layout of section.layouts) {
      if (layoutIds.has(layout.id)) {
        throw new Error(`Duplicate layout id ${layout.id} in year ${section.year}`);
      }
      layoutIds.add(layout.id);

      if (!expectedArtworkCount(layout)) {
        throw new Error(`Layout ${layout.id} has an invalid artwork count for ${layout.layout}`);
      }

      const requiresPlacement =
        layout.layout === "feature-pair" ||
        layout.layout === "collage" ||
        (layout.layout === "blank" && layout.items.length === 1);

      for (const item of layout.items) {
        const artwork = artworkById.get(item.artworkId);
        if (!artwork) {
          throw new Error(`Layout ${layout.id} references missing artwork ${item.artworkId}`);
        }
        if (artwork.hidden) {
          throw new Error(`Layout ${layout.id} references hidden artwork ${item.artworkId}`);
        }
        const assignedYear = artwork.sectionYear ?? artwork.date.year;
        if (assignedYear !== section.year) {
          throw new Error(
            `Layout ${layout.id} has cross-year artwork ${item.artworkId}: ${assignedYear} != ${section.year}`,
          );
        }
        if (usedArtworkIds.has(item.artworkId)) {
          throw new Error(`Repeated artwork ${item.artworkId} is not allowed in one compiled book`);
        }
        usedArtworkIds.add(item.artworkId);

        if (requiresPlacement && !item.placement) {
          throw new Error(`Layout ${layout.id} requires explicit placement for artwork ${item.artworkId}`);
        }
        if (item.placement) {
          assertNormalizedRect(item.placement, `Layout ${layout.id}`);
          if (
            item.placement.rotationDeg !== undefined &&
            !isFiniteNumber(item.placement.rotationDeg)
          ) {
            throw new Error(`Layout ${layout.id} has an invalid rotation`);
          }
          if (
            layout.layout === "collage" &&
            item.placement.rotationDeg !== undefined &&
            (item.placement.rotationDeg < -2 || item.placement.rotationDeg > 2)
          ) {
            throw new Error(`Layout ${layout.id} has an invalid collage rotation outside -2..2deg`);
          }
          if (
            layout.layout === "blank" &&
            (item.placement.width > 0.28 || item.placement.height > 0.28)
          ) {
            throw new Error(`Layout ${layout.id} blank placement must not exceed 0.28 × 0.28`);
          }
        }
      }
    }
  }

  for (const artwork of artworkById.values()) {
    if (!artwork.hidden && !usedArtworkIds.has(artwork.id)) {
      throw new Error(`Dangling artwork ${artwork.id} is not assigned to any layout`);
    }
  }
}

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
  validateInput(input);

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

  const pushCompilerBlank = (reason: "spread-align" | "tail-align") => {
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
    // A year always opens on a right page. When the year before it ends on the
    // left, they face each other; only otherwise does the divider need its own
    // blank left page.
    if (nextCanonicalPageNumber % 2 === 0) {
      pushCanonicalPage(
        `year:${section.year}:blank`,
        "year-divider-blank",
        "soft",
        "paper",
        { type: "year-divider", year: section.year, role: "blank" },
      );
    }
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

  // END is one dedicated physical soft leaf. Its recto must be odd/right and
  // its verso must be the following even/left face, so content can never share
  // either face of that physical sheet.
  if (nextCanonicalPageNumber % 2 === 0) pushCompilerBlank("tail-align");
  pushCanonicalPage(
    "final-soft-recto",
    "final-soft-recto",
    "soft",
    "paper",
    { type: "structural" },
  );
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

    if (right.kind === "year-divider" && right.ref.type === "year-divider") {
      const facing = left.ref.type === "layout"
        ? layoutLookup.get(`${left.ref.year}:${left.ref.layoutId}`)
        : undefined;
      rawAnchors.push({
        id: `anchor:year:${right.ref.year}`,
        kind: "year-divider",
        leftPageId: left.id,
        rightPageId: right.id,
        enginePageIndex,
        year: right.ref.year,
        layoutIds: facing ? [facing.id] : [],
        artworkIds: [...new Set(facing?.items.map((item) => item.artworkId) ?? [])],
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
      continue;
    }

    if (right.kind === "final-soft-recto") {
      rawAnchors.push({
        id: "anchor:end",
        kind: "end",
        leftPageId: left.id,
        rightPageId: right.id,
        enginePageIndex,
        year: null,
        layoutIds: [],
        artworkIds: [],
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
