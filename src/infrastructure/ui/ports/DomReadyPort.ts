export interface WaitForElementOptions {
  readonly timeoutMs?: number;
  readonly onTimeout?: () => void;
}

export interface DomReadyPort {
  readonly querySelector: (selector: string) => Element | null;
  readonly querySelectorAll: (selector: string) => Element[];
  readonly createElement: <const K extends keyof HTMLElementTagNameMap>(
    tag: K,
  ) => HTMLElementTagNameMap[K];
  readonly waitForElement: (
    selector: string,
    onFound: (el: Element) => void,
    options?: WaitForElementOptions,
  ) => void;
  readonly reload: () => void;
}
