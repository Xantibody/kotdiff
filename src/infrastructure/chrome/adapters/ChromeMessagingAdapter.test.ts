import { describe, test, expect, vi } from "vite-plus/test";

import { defined } from "../../../test-utils";
import { chromeMessagingAdapter } from "./ChromeMessagingAdapter";

vi.setConfig({ testTimeout: 5000 });

const mockAddListener =
  vi.fn<(listener: (message: unknown, sender: chrome.runtime.MessageSender) => void) => void>();
const mockSendMessage = vi.fn<(message: unknown) => Promise<unknown>>();
const mockGetURL = vi.fn<typeof chrome.runtime.getURL>();
const mockChrome = {
  runtime: {
    onMessage: { addListener: mockAddListener },
    sendMessage: mockSendMessage,
    getURL: mockGetURL,
    id: "test-extension-id",
  },
};
vi.stubGlobal("chrome", mockChrome);

describe("ChromeMessagingAdapter", () => {
  test("onMessage registers listener and delegates messages", () => {
    const handler = vi.fn<Parameters<typeof chromeMessagingAdapter.onMessage>[0]>();
    chromeMessagingAdapter.onMessage(handler);
    expect(mockAddListener).toHaveBeenCalledTimes(1);

    const registeredListener = defined(mockAddListener.mock.calls[0]?.[0]);
    const msg = { type: "kotdiff-toggle", enabled: true };
    registeredListener(msg, { id: "test-extension-id" });
    expect(handler).toHaveBeenCalledWith(msg);
  });

  test("onMessage processes message from same extension ID", () => {
    const handler = vi.fn<Parameters<typeof chromeMessagingAdapter.onMessage>[0]>();
    chromeMessagingAdapter.onMessage(handler);

    const registeredListener = defined(mockAddListener.mock.calls[0]?.[0]);
    const msg = { type: "kotdiff-toggle", enabled: true };
    registeredListener(msg, { id: "test-extension-id" });
    expect(handler).toHaveBeenCalledWith(msg);
  });

  test("onMessage ignores message from different sender ID", () => {
    const handler = vi.fn<Parameters<typeof chromeMessagingAdapter.onMessage>[0]>();
    chromeMessagingAdapter.onMessage(handler);

    const registeredListener = defined(mockAddListener.mock.calls[0]?.[0]);
    const msg = { type: "kotdiff-toggle", enabled: true };
    registeredListener(msg, { id: "some-other-extension-id" });
    expect(handler).not.toHaveBeenCalled();
  });

  test("sendMessage calls chrome.runtime.sendMessage", async () => {
    expect.hasAssertions();
    mockSendMessage.mockResolvedValue(undefined);
    const msg = { type: "kotdiff-open-dashboard" };
    await chromeMessagingAdapter.sendMessage(msg);
    expect(mockSendMessage).toHaveBeenCalledWith(msg);
  });

  test("getExtensionUrl returns chrome.runtime.getURL result", () => {
    mockGetURL.mockReturnValue("chrome-extension://abc123/dashboard.html");
    const url = chromeMessagingAdapter.getExtensionUrl("dashboard.html");
    expect(url).toBe("chrome-extension://abc123/dashboard.html");
    expect(mockGetURL).toHaveBeenCalledWith("dashboard.html");
  });
});
