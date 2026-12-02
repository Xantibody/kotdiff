import { describe, test, expect, vi } from "vite-plus/test";
import { defined } from "../../../test-utils";
import { chromeStorageAdapter, onDashboardDataChanged } from "./ChromeStorageAdapter";

vi.setConfig({ testTimeout: 5000 });

type ChangeListener = (
  changes: Readonly<Record<string, { readonly newValue?: unknown }>>,
  areaName: string,
) => void;
const mockGet = vi.fn<(key: string) => Promise<Record<string, unknown>>>();
const mockSet = vi.fn<(items: Readonly<Record<string, unknown>>) => Promise<void>>();
const mockAddListener = vi.fn<(listener: ChangeListener) => void>();
const mockRemoveListener = vi.fn<(listener: ChangeListener) => void>();
const mockChrome = {
  storage: {
    local: { get: mockGet, set: mockSet },
    onChanged: { addListener: mockAddListener, removeListener: mockRemoveListener },
  },
};
vi.stubGlobal("chrome", mockChrome);

describe("ChromeStorageAdapter", () => {
  test("getDashboardData returns stored data", async () => {
    expect.hasAssertions();
    const data = { rows: [], leaveBalances: [], generatedAt: "2024-01-01T00:00:00.000Z" };
    mockGet.mockResolvedValue({ kotdiff_dashboard_data: data });
    await expect(chromeStorageAdapter.getDashboardData()).resolves.toStrictEqual(data);
    expect(mockGet).toHaveBeenCalledWith("kotdiff_dashboard_data");
  });

  test("getDashboardData returns null when not set", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({});
    await expect(chromeStorageAdapter.getDashboardData()).resolves.toBeNull();
  });

  test("setDashboardData calls chrome.storage.local.set", async () => {
    expect.hasAssertions();
    const data = { rows: [], leaveBalances: [], generatedAt: "2024-01-01T00:00:00.000Z" };
    mockSet.mockResolvedValue(undefined);
    await chromeStorageAdapter.setDashboardData(data);
    expect(mockSet).toHaveBeenCalledWith({ kotdiff_dashboard_data: data });
  });
});

function captureListener(handler: Parameters<typeof onDashboardDataChanged>[0]) {
  onDashboardDataChanged(handler);
  return defined(mockAddListener.mock.calls[0]?.[0]);
}

describe("onDashboardDataChanged", () => {
  const validData = { rows: [], leaveBalances: [], generatedAt: "2024-01-01T00:00:00.000Z" };

  test("calls handler when dashboard data changes in local storage", () => {
    const handler = vi.fn<Parameters<typeof onDashboardDataChanged>[0]>();
    const listener = captureListener(handler);
    listener({ kotdiff_dashboard_data: { newValue: validData } }, "local");
    expect(handler).toHaveBeenCalledWith(validData);
  });

  test("ignores changes to other keys", () => {
    const handler = vi.fn<Parameters<typeof onDashboardDataChanged>[0]>();
    const listener = captureListener(handler);
    listener({ some_other_key: { newValue: { foo: "bar" } } }, "local");
    expect(handler).not.toHaveBeenCalled();
  });

  test("ignores changes outside the local area", () => {
    const handler = vi.fn<Parameters<typeof onDashboardDataChanged>[0]>();
    const listener = captureListener(handler);
    listener({ kotdiff_dashboard_data: { newValue: validData } }, "sync");
    expect(handler).not.toHaveBeenCalled();
  });

  test("ignores invalid or removed data", () => {
    const handler = vi.fn<Parameters<typeof onDashboardDataChanged>[0]>();
    const listener = captureListener(handler);
    listener({ kotdiff_dashboard_data: { newValue: { bogus: true } } }, "local");
    listener({ kotdiff_dashboard_data: {} }, "local");
    expect(handler).not.toHaveBeenCalled();
  });

  test("returns an unsubscribe function that removes the registered listener", () => {
    const unsubscribe = onDashboardDataChanged(
      vi.fn<Parameters<typeof onDashboardDataChanged>[0]>(),
    );
    const registered = defined(mockAddListener.mock.calls.at(-1)?.[0]);
    unsubscribe();
    expect(mockRemoveListener).toHaveBeenCalledWith(registered);
  });
});
