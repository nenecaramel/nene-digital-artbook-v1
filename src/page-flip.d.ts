declare module "page-flip" {
  type PageFlipEvent = {
    data: number | string | boolean | object | null;
  };

  export class PageFlip {
    constructor(host: HTMLElement, settings: Record<string, unknown>);
    loadFromHTML(items: NodeListOf<HTMLElement> | HTMLElement[]): void;
    flipNext(corner?: string): void;
    flipPrev(corner?: string): void;
    turnToPage(pageIndex: number): void;
    getCurrentPageIndex(): number;
    on(event: string, callback: (event: PageFlipEvent) => void): PageFlip;
    off(event: string): void;
    destroy(): void;
  }

  const pageFlipPackage: { PageFlip: typeof PageFlip };
  export default pageFlipPackage;
}
