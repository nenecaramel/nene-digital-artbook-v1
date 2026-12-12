import type { BookLayoutEntry } from "../book/bookModel";

// Chinese wording for the editor page. Values sent to the server stay the same.

export const LAYOUT_LABELS: Record<BookLayoutEntry["layout"], string> = {
  single: "单页·留白",
  full: "单页·铺满",
  "spread-full": "跨页·铺满",
  "spread-margin": "跨页·留白",
  "feature-pair": "主图配小图",
  collage: "拼贴",
  blank: "空白页",
};

export const INSERTION_LABELS = {
  "section-end": "放在这一年最后",
  before: "放在某个版面前面",
  after: "放在某个版面后面",
  "left-of": "和某个单页并排，放左边",
  "right-of": "和某个单页并排，放右边",
} as const;

export const STATUS_LABELS = {
  loading: "正在读取…",
  analyzing: "正在读取图片…",
  saving: "正在保存…",
  reordering: "正在调整顺序…",
  ready: "就绪",
} as const;
