export interface WaitForElementOptions {
  timeoutMs?: number;
  onTimeout?: () => void;
}

export interface DomReadyPort {
  querySelector: (selector: string) => Element | null;
  querySelectorAll: (selector: string) => Element[];
  createElement: <const K extends keyof HTMLElementTagNameMap>(tag: K) => HTMLElementTagNameMap[K];
  waitForElement: (
    selector: string,
    onFound: (el: Element) => void,
    options?: WaitForElementOptions,
  ) => void;
  reload: () => void;
}
