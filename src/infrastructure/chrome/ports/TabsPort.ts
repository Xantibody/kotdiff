import type { KotdiffMessage } from "../../../application/types";

export interface TabsPort {
  readonly openTab: (url: string) => Promise<void>;
  readonly sendToTab: (tabId: number, message: KotdiffMessage) => Promise<void>;
  readonly queryByUrl: (url: string) => Promise<number[]>;
  readonly activateTab: (tabId: number) => Promise<void>;
}
