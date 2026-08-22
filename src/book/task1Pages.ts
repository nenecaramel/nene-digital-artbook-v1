import type { SpikePage } from "./types";

export const TASK1_PAGES: readonly SpikePage[] = [
  {
    id: "front-cover-outer",
    label: "NENE front cover",
    density: "hard",
    surface: "kraft",
    role: "front-cover-outer",
  },
  {
    id: "front-cover-inner",
    label: "inside front cover",
    density: "hard",
    surface: "kraft",
    role: "front-cover-inner",
  },
  {
    id: "title-recto",
    label: "NENE · title",
    density: "hard",
    surface: "paper",
    role: "title-recto",
  },
  {
    id: "title-verso",
    label: "title verso blank",
    density: "hard",
    surface: "paper",
    role: "title-verso",
  },
  {
    id: "soft-a-front",
    label: "soft page A front",
    density: "soft",
    surface: "paper",
    role: "soft",
  },
  {
    id: "soft-a-back",
    label: "soft page A back",
    density: "soft",
    surface: "paper",
    role: "soft",
  },
  {
    id: "soft-b-front",
    label: "soft page B front",
    density: "soft",
    surface: "paper",
    role: "soft",
  },
  {
    id: "final-soft-blank",
    label: "final soft blank",
    density: "soft",
    surface: "paper",
    role: "final-soft-blank",
  },
  {
    id: "back-cover-inner",
    label: "inside back cover",
    density: "hard",
    surface: "kraft",
    role: "back-cover-inner",
  },
  {
    id: "back-cover-outer",
    label: "NENE · back cover",
    density: "hard",
    surface: "kraft",
    role: "back-cover-outer",
  },
];
