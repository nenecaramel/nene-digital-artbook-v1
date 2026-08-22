import type { SpikePage } from "./types";

export const TASK1_PAGES: readonly SpikePage[] = [
  {
    id: "front-cover",
    label: "NENE",
    density: "hard",
    role: "front-cover",
  },
  {
    id: "title-page",
    label: "NENE · title",
    density: "hard",
    role: "title",
  },
  {
    id: "soft-page-a",
    label: "soft page A",
    density: "soft",
    role: "soft",
  },
  {
    id: "soft-page-b",
    label: "soft page B",
    density: "soft",
    role: "soft",
  },
  {
    id: "final-soft-blank",
    label: "final soft blank",
    density: "soft",
    role: "final-soft-blank",
  },
  {
    id: "back-cover",
    label: "NENE · back cover",
    density: "hard",
    role: "back-cover",
  },
];
