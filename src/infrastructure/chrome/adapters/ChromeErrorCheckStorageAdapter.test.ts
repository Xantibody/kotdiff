import { describe, expect, test, vi } from "vite-plus/test";
import { chromeErrorCheckStorageAdapter } from "./ChromeErrorCheckStorageAdapter";

vi.setConfig({ testTimeout: 5000 });

const KEY = "kotdiff_error_check";
const mockGet = vi.fn<(key: string) => Promise<Record<string, unknown>>>();
const mockSet = vi.fn<(items: Readonly<Record<string, unknown>>) => Promise<void>>();
vi.stubGlobal("chrome", { storage: { local: { get: mockGet, set: mockSet } } });

describe("ChromeErrorCheckStorageAdapter", () => {
  test("reads the check as off with no URL before anything was saved", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({});
    await expect(chromeErrorCheckStorageAdapter.getErrorCheck()).resolves.toStrictEqual({
      enabled: false,
      timecardUrl: null,
      errorWork: [],
    });
  });

  test("saving the URL keeps the on/off setting", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ [KEY]: { enabled: true, timecardUrl: null } });
    await chromeErrorCheckStorageAdapter.setTimecardUrl("https://example.kingoftime.jp/admin/x");
    expect(mockSet).toHaveBeenCalledWith({
      [KEY]: { enabled: true, timecardUrl: "https://example.kingoftime.jp/admin/x", errorWork: [] },
    });
  });

  test("turning the check off keeps the URL", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ [KEY]: { enabled: true, timecardUrl: "u" } });
    await chromeErrorCheckStorageAdapter.setErrorCheckEnabled(false);
    expect(mockSet).toHaveBeenCalledWith({
      [KEY]: { enabled: false, timecardUrl: "u", errorWork: [] },
    });
  });

  test("saving the error days keeps the on/off setting and the URL", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ [KEY]: { enabled: true, timecardUrl: "u", errorWork: ["old"] } });
    await chromeErrorCheckStorageAdapter.setErrorWork(["12/04（金） 打刻がない"]);
    expect(mockSet).toHaveBeenCalledWith({
      [KEY]: { enabled: true, timecardUrl: "u", errorWork: ["12/04（金） 打刻がない"] },
    });
  });

  test("reads error days saved in another shape as none", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ [KEY]: { enabled: true, timecardUrl: "u", errorWork: [1] } });
    await expect(chromeErrorCheckStorageAdapter.getErrorCheck()).resolves.toStrictEqual({
      enabled: true,
      timecardUrl: "u",
      errorWork: [],
    });
  });
});
