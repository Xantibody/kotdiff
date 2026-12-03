import { describe, test, expect, vi } from "vite-plus/test";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { defined } from "../test-utils";
import { Popup } from "./Popup";
import type { PopupDeps } from "./Popup";
import type { ErrorCheckLogEntry } from "../infrastructure/chrome/ports/ErrorCheckLogPort";
import type { DashboardData, DashboardRow } from "../types";

vi.setConfig({ testTimeout: 5000 });

interface FakeOptions {
  readonly enabled?: boolean;
  readonly granted?: boolean;
  readonly entries?: readonly ErrorCheckLogEntry[];
  readonly errorWork?: readonly string[];
  readonly timecardUrl?: string;
  readonly month?: DashboardData;
}

// 2026-07-02 15:00 JST
const NOW = new Date("2026-07-02T06:00:00.000Z");

function workday(date: string, overrides: Partial<DashboardRow> = {}): DashboardRow {
  return {
    date,
    dayType: "平日",
    isWeekend: false,
    actual: null,
    fixedWork: null,
    overtime: null,
    breakTime: null,
    startTime: null,
    endTime: null,
    breakStarts: [],
    breakEnds: [],
    schedule: null,
    working: true,
    nightOvertime: null,
    ...overrides,
  };
}

// Saved at 14:30 JST: a 9h day yesterday, and today's shift open since 9:00 with a 1h break
const MONTH: DashboardData = {
  rows: [
    workday("07/01（水）", { actual: 9, startTime: "9:00", endTime: "19:00" }),
    workday("07/02（木）", { startTime: "9:00", breakStarts: ["12:00"], breakEnds: ["13:00"] }),
    workday("07/03（金）"),
  ],
  leaveBalances: [],
  generatedAt: "2026-07-02T05:30:00.000Z",
};

function fakes(options: FakeOptions = {}): PopupDeps {
  return {
    storage: {
      getErrorCheck: vi.fn<PopupDeps["storage"]["getErrorCheck"]>().mockResolvedValue({
        enabled: options.enabled ?? false,
        timecardUrl: options.timecardUrl ?? null,
        errorWork: options.errorWork ?? [],
      }),
    },
    log: {
      read: vi.fn<PopupDeps["log"]["read"]>().mockResolvedValue(options.entries ?? []),
      onChanged: vi.fn<PopupDeps["log"]["onChanged"]>().mockReturnValue(() => {}),
    },
    permissions: {
      requestOrigins: vi
        .fn<PopupDeps["permissions"]["requestOrigins"]>()
        .mockResolvedValue(options.granted ?? true),
    },
    messaging: {
      sendMessage: vi.fn<PopupDeps["messaging"]["sendMessage"]>().mockResolvedValue(undefined),
      getExtensionUrl: vi
        .fn<PopupDeps["messaging"]["getExtensionUrl"]>()
        .mockImplementation((path) => `chrome-extension://id/${path}`),
    },
    tabs: { openTab: vi.fn<PopupDeps["tabs"]["openTab"]>().mockResolvedValue(undefined) },
    month: {
      read: vi.fn<PopupDeps["month"]["read"]>().mockResolvedValue(options.month ?? null),
      onChanged: vi.fn<PopupDeps["month"]["onChanged"]>().mockReturnValue(() => {}),
    },
    now: () => NOW,
    close: vi.fn<PopupDeps["close"]>(),
  };
}

// The switch stays disabled until the saved state is read
async function errorCheckSwitch(): Promise<HTMLElement> {
  const element = screen.getByRole("switch", { name: "エラー勤務を通知する" });
  await waitFor(() => {
    expect(element.hasAttribute("disabled")).toBe(false);
  });
  return element;
}

async function switchState(): Promise<string | null> {
  const element = await errorCheckSwitch();
  return element.getAttribute("aria-checked");
}

describe("Popup", () => {
  test("shows the time saved and the clock-out target from the saved month, as of now", async () => {
    expect.hasAssertions();
    render(<Popup deps={fakes({ month: MONTH })} />);
    await expect(screen.findByText("+1:00")).resolves.toBeDefined();
    // 9:00 to 15:00 less the break is 5h; with +1h saved, 2h are left
    expect(screen.getByText("あと 2:00 で貯金±0（退勤目安 17:00）")).toBeDefined();
    expect(screen.getByText("14:30 時点の KOT のデータ")).toBeDefined();
  });

  test("keeps to the time saved: no days left, hours required or overtime", async () => {
    expect.hasAssertions();
    render(<Popup deps={fakes({ month: MONTH })} />);
    await screen.findByText("+1:00");
    expect(screen.queryByText(/必要時間|残業/u)).toBeNull();
  });

  test("says how much is saved by leaving now once today's hours are done", async () => {
    expect.hasAssertions();
    const early = { ...MONTH, rows: [workday("07/02（木）", { startTime: "5:00" })] };
    render(<Popup deps={fakes({ month: early })} />);
    // 5:00 to 15:00 is 10h, 2h over the day's 8h
    await expect(screen.findByText("今退勤すると貯金 +2:00")).resolves.toBeDefined();
  });

  test("shows no clock-out target when no shift is open", async () => {
    expect.hasAssertions();
    const done = { ...MONTH, rows: MONTH.rows.slice(0, 1) };
    render(<Popup deps={fakes({ month: done })} />);
    await screen.findByText("+1:00");
    expect(screen.queryByText(/退勤/u)).toBeNull();
  });

  test("asks to open the timecard once before any month was saved", async () => {
    expect.hasAssertions();
    render(<Popup deps={fakes()} />);
    await expect(
      screen.findByText("KOT のタイムカードを一度開くと、時間貯金と退勤目安を表示します"),
    ).resolves.toBeDefined();
  });

  test("shows the month a check saves while the popup is open", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<Popup deps={deps} />);
    await waitFor(() => {
      expect(deps.month.onChanged).toHaveBeenCalledWith(expect.any(Function));
    });
    act(() => {
      defined(vi.mocked(deps.month.onChanged).mock.calls[0]?.[0])(MONTH);
    });
    expect(screen.getByText("あと 2:00 で貯金±0（退勤目安 17:00）")).toBeDefined();
  });

  test("shows the saved state of the 15-minute check", async () => {
    expect.hasAssertions();
    render(<Popup deps={fakes({ enabled: true })} />);
    await expect(switchState()).resolves.toBe("true");
  });

  test("turning the check on asks for KOT access, then tells the background", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<Popup deps={deps} />);
    await userEvent.click(await errorCheckSwitch());
    expect(deps.permissions.requestOrigins).toHaveBeenCalledWith(["https://*.kingoftime.jp/*"]);
    expect(deps.messaging.sendMessage).toHaveBeenCalledWith({
      type: "kotdiff-error-check-switch",
      enabled: true,
    });
    await expect(switchState()).resolves.toBe("true");
  });

  test("a declined permission leaves the check off", async () => {
    expect.hasAssertions();
    const deps = fakes({ granted: false });
    render(<Popup deps={deps} />);
    await userEvent.click(await errorCheckSwitch());
    expect(deps.messaging.sendMessage).not.toHaveBeenCalled();
    await expect(switchState()).resolves.toBe("false");
  });

  test("turning the check off tells the background without asking for access", async () => {
    expect.hasAssertions();
    const deps = fakes({ enabled: true });
    render(<Popup deps={deps} />);
    await userEvent.click(await errorCheckSwitch());
    expect(deps.permissions.requestOrigins).not.toHaveBeenCalled();
    expect(deps.messaging.sendMessage).toHaveBeenCalledWith({
      type: "kotdiff-error-check-switch",
      enabled: false,
    });
  });

  test("the dashboard button asks the background to open it and closes the popup", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<Popup deps={deps} />);
    await userEvent.click(screen.getByRole("button", { name: "ダッシュボードを開く" }));
    expect(deps.messaging.sendMessage).toHaveBeenCalledWith({ type: "kotdiff-open-dashboard" });
    expect(deps.close).toHaveBeenCalledTimes(1);
  });

  test("the debug button opens the debug page in a tab", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<Popup deps={deps} />);
    await userEvent.click(screen.getByRole("button", { name: "デバッグ" }));
    expect(deps.tabs.openTab).toHaveBeenCalledWith("chrome-extension://id/debug.html");
    expect(deps.close).toHaveBeenCalledTimes(1);
  });

  test("opens the timecard the user last opened on KOT", async () => {
    expect.hasAssertions();
    const url =
      "https://s2.ta.kingoftime.jp/admin/abc123?page_id=/working/monthly_individual_working_list";
    const deps = fakes({ timecardUrl: url });
    render(<Popup deps={deps} />);
    await userEvent.click(await screen.findByRole("button", { name: "KOT のタイムカードを開く" }));
    expect(deps.tabs.openTab).toHaveBeenCalledWith(url);
    expect(deps.close).toHaveBeenCalledTimes(1);
  });

  // KOT's server differs by contract (s2, s3, ...), so there is no address to fall back on
  test("has no KOT button before any timecard was opened", async () => {
    expect.hasAssertions();
    render(<Popup deps={fakes()} />);
    await errorCheckSwitch();
    expect(screen.queryByRole("button", { name: "KOT のタイムカードを開く" })).toBeNull();
  });

  test("says when the last check ran", async () => {
    expect.hasAssertions();
    render(
      <Popup
        deps={fakes({
          entries: [
            { at: "2026-12-02T03:00:00.000Z", level: "info", source: "alarm", message: "x" },
          ],
        })}
      />,
    );
    await expect(screen.findByText(/^最終確認 \d\d:\d\d$/u)).resolves.toBeDefined();
  });

  test("points to the debug page when the last check failed", async () => {
    expect.hasAssertions();
    render(
      <Popup
        deps={fakes({
          entries: [
            { at: "2026-12-02T03:00:00.000Z", level: "info", source: "alarm", message: "x" },
            { at: "2026-12-02T03:15:00.000Z", level: "error", source: "alarm", message: "y" },
          ],
        })}
      />,
    );
    await expect(
      screen.findByText(/確認できませんでした。詳しくはデバッグ画面を見てください/u),
    ).resolves.toBeDefined();
  });

  test("lists the error days of the last check, one line each", async () => {
    expect.hasAssertions();
    render(
      <Popup
        deps={fakes({
          errorWork: ["12/04（金） 09:00 出勤の退勤打刻がない", "12/05（土） 打刻がない"],
        })}
      />,
    );
    await expect(screen.findByText("エラー勤務 2日")).resolves.toBeDefined();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toStrictEqual([
      "12/04（金） 09:00 出勤の退勤打刻がない",
      "12/05（土） 打刻がない",
    ]);
  });

  test("shows no list when the last check found no error days", async () => {
    expect.hasAssertions();
    render(<Popup deps={fakes()} />);
    await errorCheckSwitch();
    expect(screen.queryByRole("list")).toBeNull();
  });

  test("updates the list when a check finishes while the popup is open", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<Popup deps={deps} />);
    await errorCheckSwitch();
    vi.mocked(deps.storage.getErrorCheck).mockResolvedValue({
      enabled: true,
      timecardUrl: null,
      errorWork: ["12/04（金） 打刻がない"],
    });
    const onLogChanged = vi.mocked(deps.log.onChanged).mock.calls[0]?.[0];
    onLogChanged?.([
      { at: "2026-12-02T03:00:00.000Z", level: "info", source: "alarm", message: "x" },
    ]);
    await expect(screen.findByText("エラー勤務 1日")).resolves.toBeDefined();
  });
});
