import { describe, test, expect, vi, beforeEach } from "vite-plus/test";

import { defined } from "../../../test-utils";
import { chromeActionAdapter } from "./ChromeActionAdapter";

const mockAddListener = vi.fn<(listener: (tab: Pick<chrome.tabs.Tab, "id">) => void) => void>();
const mockChrome = {
  action: {
    onClicked: { addListener: mockAddListener },
  },
};
vi.stubGlobal("chrome", mockChrome);

describe("ChromeActionAdapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("onClicked registers listener and calls handler with tabId", () => {
    const handler = vi.fn<Parameters<typeof chromeActionAdapter.onClicked>[0]>();
    chromeActionAdapter.onClicked(handler);
    expect(mockAddListener).toHaveBeenCalledTimes(1);

    const registeredListener = defined(mockAddListener.mock.calls[0]?.[0]);
    registeredListener({ id: 7 });
    expect(handler).toHaveBeenCalledWith(7);
  });

  test("onClicked does not call handler when tab.id is undefined", () => {
    const handler = vi.fn<Parameters<typeof chromeActionAdapter.onClicked>[0]>();
    chromeActionAdapter.onClicked(handler);

    const registeredListener = defined(mockAddListener.mock.calls[0]?.[0]);
    registeredListener({ id: undefined });
    expect(handler).not.toHaveBeenCalled();
  });
});
