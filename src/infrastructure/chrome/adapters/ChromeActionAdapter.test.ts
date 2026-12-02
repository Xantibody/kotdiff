import { describe, test, expect, vi } from "vite-plus/test";

import { chromeActionAdapter } from "./ChromeActionAdapter";

vi.setConfig({ testTimeout: 5000 });

const setBadgeText = vi
  .fn<(details: Readonly<{ text: string }>) => Promise<void>>()
  .mockResolvedValue();
const setBadgeBackgroundColor = vi
  .fn<(details: Readonly<{ color: string }>) => Promise<void>>()
  .mockResolvedValue();
const setTitle = vi
  .fn<(details: Readonly<{ title: string }>) => Promise<void>>()
  .mockResolvedValue();
const getBadgeText = vi
  .fn<(details: Readonly<Record<string, never>>) => Promise<string>>()
  .mockResolvedValue("3");
vi.stubGlobal("chrome", {
  action: { setBadgeText, setBadgeBackgroundColor, setTitle, getBadgeText },
});

describe("ChromeActionAdapter", () => {
  test("setBadge sets the text, its colour and the tooltip", async () => {
    expect.hasAssertions();
    await chromeActionAdapter.setBadge({ text: "2", color: "#d32f2f", title: "KotDiff" });
    expect(setBadgeText).toHaveBeenCalledWith({ text: "2" });
    expect(setBadgeBackgroundColor).toHaveBeenCalledWith({ color: "#d32f2f" });
    expect(setTitle).toHaveBeenCalledWith({ title: "KotDiff" });
  });

  test("getBadgeText reads the text the icon shows now", async () => {
    expect.hasAssertions();
    await expect(chromeActionAdapter.getBadgeText()).resolves.toBe("3");
  });
});
