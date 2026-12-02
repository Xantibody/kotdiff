import { describe, test, expect, vi } from "vite-plus/test";
import { chromeTabsAdapter } from "./ChromeTabsAdapter";

vi.setConfig({ testTimeout: 5000 });

const mockCreate = vi.fn<(props: Readonly<chrome.tabs.CreateProperties>) => Promise<unknown>>();
const mockSendMessage = vi.fn<(tabId: number, message: unknown) => Promise<unknown>>();
const mockQuery = vi.fn<(info: chrome.tabs.QueryInfo) => Promise<Pick<chrome.tabs.Tab, "id">[]>>();
const mockUpdate =
  vi.fn<(tabId: number, props: Readonly<chrome.tabs.UpdateProperties>) => Promise<unknown>>();
const mockChrome = {
  tabs: { create: mockCreate, sendMessage: mockSendMessage, query: mockQuery, update: mockUpdate },
};
vi.stubGlobal("chrome", mockChrome);

describe("ChromeTabsAdapter", () => {
  test("openTab calls chrome.tabs.create with url", async () => {
    expect.hasAssertions();
    mockCreate.mockResolvedValue(undefined);
    await chromeTabsAdapter.openTab("https://example.com");
    expect(mockCreate).toHaveBeenCalledWith({ url: "https://example.com" });
  });

  test("sendToTab calls chrome.tabs.sendMessage with tabId and message", async () => {
    expect.hasAssertions();
    mockSendMessage.mockResolvedValue(undefined);
    const message = { type: "kotdiff-open-dashboard" } as const;
    await chromeTabsAdapter.sendToTab(42, message);
    expect(mockSendMessage).toHaveBeenCalledWith(42, message);
  });

  test("sendToTab passes arbitrary message payload", async () => {
    expect.hasAssertions();
    mockSendMessage.mockResolvedValue(undefined);
    await chromeTabsAdapter.sendToTab(1, { type: "kotdiff-open-dashboard" });
    expect(mockSendMessage).toHaveBeenCalledWith(1, { type: "kotdiff-open-dashboard" });
  });

  test("queryByUrl returns array of tab IDs matching the URL", async () => {
    expect.hasAssertions();
    mockQuery.mockResolvedValue([{ id: 10 }, { id: 20 }]);
    const result = await chromeTabsAdapter.queryByUrl("https://example.com/*");
    expect(mockQuery).toHaveBeenCalledWith({ url: "https://example.com/*" });
    expect(result).toStrictEqual([10, 20]);
  });

  test("queryByUrl returns empty array when no tabs match", async () => {
    expect.hasAssertions();
    mockQuery.mockResolvedValue([]);
    const result = await chromeTabsAdapter.queryByUrl("https://example.com/*");
    expect(result).toStrictEqual([]);
  });

  test("queryByUrl filters out tabs with undefined id", async () => {
    expect.hasAssertions();
    mockQuery.mockResolvedValue([{ id: 5 }, { id: undefined }, { id: 15 }]);
    const result = await chromeTabsAdapter.queryByUrl("https://example.com/*");
    expect(result).toStrictEqual([5, 15]);
  });

  test("activateTab calls chrome.tabs.update with active: true", async () => {
    expect.hasAssertions();
    mockUpdate.mockResolvedValue(undefined);
    await chromeTabsAdapter.activateTab(99);
    expect(mockUpdate).toHaveBeenCalledWith(99, { active: true });
  });
});
