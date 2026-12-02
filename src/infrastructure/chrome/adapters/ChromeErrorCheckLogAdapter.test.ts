import { describe, expect, test, vi } from "vite-plus/test";
import { defined } from "../../../test-utils";
import { chromeErrorCheckLogAdapter } from "./ChromeErrorCheckLogAdapter";
import type { ErrorCheckLogEntry } from "../ports/ErrorCheckLogPort";

vi.setConfig({ testTimeout: 5000 });

const KEY = "kotdiff_error_check_log";

type ChangeListener = (
  changes: Readonly<Record<string, { readonly newValue?: unknown }>>,
  areaName: string,
) => void;

const mockGet = vi.fn<(key: string) => Promise<Record<string, unknown>>>();
const mockSet = vi.fn<(items: Readonly<Record<string, unknown>>) => Promise<void>>();
const mockRemove = vi.fn<(key: string) => Promise<void>>();
const mockAddListener = vi.fn<(listener: ChangeListener) => void>();
const mockRemoveListener = vi.fn<(listener: ChangeListener) => void>();
vi.stubGlobal("chrome", {
  storage: {
    local: { get: mockGet, set: mockSet, remove: mockRemove },
    onChanged: { addListener: mockAddListener, removeListener: mockRemoveListener },
  },
});

function entry(message: string): ErrorCheckLogEntry {
  return { at: "2026-12-02T03:00:00.000Z", level: "info", source: "15 分おき", message };
}

describe("ChromeErrorCheckLogAdapter", () => {
  test("reads an empty log before anything was written", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({});
    await expect(chromeErrorCheckLogAdapter.read()).resolves.toStrictEqual([]);
  });

  test("adds an entry after the ones already kept", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ [KEY]: [entry("1")] });
    await chromeErrorCheckLogAdapter.append(entry("2"));
    expect(mockSet).toHaveBeenCalledWith({ [KEY]: [entry("1"), entry("2")] });
  });

  test("keeps only the newest 100 entries", async () => {
    expect.hasAssertions();
    const kept = Array.from({ length: 100 }, (_, i) => entry(String(i)));
    mockGet.mockResolvedValue({ [KEY]: kept });
    await chromeErrorCheckLogAdapter.append(entry("new"));
    const written = defined(mockSet.mock.calls[0]?.[0][KEY]) as readonly ErrorCheckLogEntry[];
    expect(written).toHaveLength(100);
    expect(written[0]?.message).toBe("1");
    expect(written.at(-1)?.message).toBe("new");
  });

  test("drops anything in the log that is not an entry", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ [KEY]: [entry("ok"), { at: 1 }, "text"] });
    await expect(chromeErrorCheckLogAdapter.read()).resolves.toStrictEqual([entry("ok")]);
  });

  test("clearing removes the whole log", async () => {
    expect.hasAssertions();
    await chromeErrorCheckLogAdapter.clear();
    expect(mockRemove).toHaveBeenCalledWith(KEY);
  });

  test("passes the new log on when it changes, and stops when asked", () => {
    const handler = vi.fn<(entries: readonly ErrorCheckLogEntry[]) => void>();
    const stop = chromeErrorCheckLogAdapter.onChanged(handler);
    const listener = defined(mockAddListener.mock.calls[0]?.[0]);
    listener({ other: { newValue: 1 } }, "local");
    listener({ [KEY]: { newValue: [entry("a")] } }, "sync");
    listener({ [KEY]: { newValue: [entry("a")] } }, "local");
    listener({ [KEY]: {} }, "local");
    expect(handler.mock.calls).toStrictEqual([[[entry("a")]], [[]]]);
    stop();
    expect(mockRemoveListener).toHaveBeenCalledWith(listener);
  });
});
