declare module "page-flip" {
  type PageFlipEvent = {
    data: number | string | boolean | object | null;
  };

  type PageFlipPoint = {
    x: number;
    y: number;
  };

  type PageFlipSettings = {
    flippingTime: number;
    [key: string]: unknown;
  };

  export class PageFlip {
    constructor(host: HTMLElement, settings: Record<string, unknown>);
    loadFromHTML(items: NodeListOf<HTMLElement> | HTMLElement[]): void;
    flipNext(corner?: string): void;
    flipPrev(corner?: string): void;
    turnToPage(pageIndex: number): void;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getSettings(): PageFlipSettings;
    startUserTouch(point: PageFlipPoint): void;
    userMove(point: PageFlipPoint, isTouch: boolean): void;
    userStop(point: PageFlipPoint, isSwipe?: boolean): void;
    on(event: string, callback: (event: PageFlipEvent) => void): PageFlip;
    off(event: string): void;
    destroy(): void;
  }

  const pageFlipPackage: { PageFlip: typeof PageFlip };
  export default pageFlipPackage;
}
