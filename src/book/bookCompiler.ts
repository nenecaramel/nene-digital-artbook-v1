import type { CompileCanonicalBookInput, CompiledBook } from "./bookModel";

export function compileCanonicalBook(input: CompileCanonicalBookInput): CompiledBook {
  const firstYear = input.years[0]?.year ?? 0;
  const lastYear = input.years.at(-1)?.year ?? firstYear;

  return {
    pages: [],
    anchors: [],
    indexEntries: [],
    yearRange: { start: firstYear, end: lastYear },
    pageIndexById: {},
    anchorById: {},
    yearToAnchorId: {},
    artworkToAnchorId: {},
  };
}
