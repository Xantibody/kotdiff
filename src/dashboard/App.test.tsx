import { describe, test, expect, vi, beforeEach } from "vite-plus/test";
import { render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import type { DashboardData } from "../types";
import { defined } from "../test-utils";

vi.setConfig({ testTimeout: 5000 });

type ChangeListener = (changes: Record<string, { newValue?: unknown }>, areaName: string) => void;

const mockDashboardData: DashboardData = {
  generatedAt: "2026-03-18T09:00:00.000Z",
  leaveBalances: [],
  rows: [
    {
      date: "03/01（月）",
      dayType: "平日",
      isWeekend: false,
      actual: 8,
      fixedWork: 8,
      overtime: 0,
      breakTime: 1,
      startTime: "09:00",
      endTime: "18:00",
      breakStarts: ["12:00"],
      breakEnds: ["13:00"],
      schedule: null,
      working: true,
      nightOvertime: 0,
    },
  ],
};

const storageGet = vi.fn<(key: string) => Promise<Record<string, unknown>>>();
const storageSet = vi.fn<(items: Record<string, unknown>) => Promise<void>>();
const onChangedAddListener = vi.fn<(listener: ChangeListener) => void>();
const onChangedRemoveListener = vi.fn<(listener: ChangeListener) => void>();

describe("App", () => {
  beforeEach(() => {
    storageGet.mockReset().mockResolvedValue({});
    storageSet.mockReset().mockResolvedValue(undefined);
    onChangedAddListener.mockReset();
    onChangedRemoveListener.mockReset();
    vi.stubGlobal("chrome", {
      storage: {
        local: { get: storageGet, set: storageSet },
        onChanged: { addListener: onChangedAddListener, removeListener: onChangedRemoveListener },
      },
    });
  });

  test("renders loading/no-data state when chrome storage returns nothing", async () => {
    expect.hasAssertions();
    storageGet.mockResolvedValue({});

    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(
          "データがありません。KING OF TIME のページからダッシュボードを開いてください。",
        ),
      ).toBeInTheDocument();
    });
  });

  test("renders dashboard heading when data is available", async () => {
    expect.hasAssertions();
    storageGet.mockResolvedValue({
      kotdiff_dashboard_data: mockDashboardData,
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("KotDiff Dashboard")).toBeInTheDocument();
    });
  });

  test("renders generatedAt timestamp when data is available", async () => {
    expect.hasAssertions();
    storageGet.mockResolvedValue({
      kotdiff_dashboard_data: mockDashboardData,
    });

    render(<App />);

    await waitFor(() => {
      // The date should be displayed somewhere in the DOM
      const dateString = new Date(mockDashboardData.generatedAt).toLocaleString("ja-JP");
      expect(screen.getByText(dateString)).toBeInTheDocument();
    });
  });

  test("renders summary cards section when data is available", async () => {
    expect.hasAssertions();
    storageGet.mockResolvedValue({
      kotdiff_dashboard_data: mockDashboardData,
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("時間貯金")).toBeInTheDocument();
      expect(screen.getByText("残り日数")).toBeInTheDocument();
    });
  });

  test("storage の変更を購読してダッシュボードを最新化する (issue #29)", async () => {
    expect.hasAssertions();
    storageGet.mockResolvedValue({
      kotdiff_dashboard_data: mockDashboardData,
    });

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("KotDiff Dashboard")).toBeInTheDocument();
    });

    const listener = defined(onChangedAddListener.mock.calls[0]?.[0]);

    const updated = { ...mockDashboardData, generatedAt: "2026-03-19T10:00:00.000Z" };
    listener({ kotdiff_dashboard_data: { newValue: updated } }, "local");

    await waitFor(() => {
      const dateString = new Date(updated.generatedAt).toLocaleString("ja-JP");
      expect(screen.getByText(dateString)).toBeInTheDocument();
    });
  });

  test("アンマウント時に storage リスナーを解除する", async () => {
    expect.hasAssertions();
    storageGet.mockResolvedValue({
      kotdiff_dashboard_data: mockDashboardData,
    });

    const { unmount } = render(<App />);
    await waitFor(() => {
      expect(onChangedAddListener).toHaveBeenCalledTimes(1);
    });

    const registered = defined(onChangedAddListener.mock.calls[0]?.[0]);
    unmount();
    expect(onChangedRemoveListener).toHaveBeenCalledWith(registered);
  });
});
