import { describe, test, expect, vi } from "vite-plus/test";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { defined } from "../test-utils";
import { DebugPage } from "./DebugPage";
import type { DebugDeps } from "./DebugPage";
import type { ErrorCheckLogEntry } from "../infrastructure/chrome/ports/ErrorCheckLogPort";

vi.setConfig({ testTimeout: 5000 });

const TIMECARD_URL =
  "https://s2.ta.kingoftime.jp/admin/abcdefghijklmnop?page_id=/working/monthly_individual_working_list";

function entry(overrides: Partial<ErrorCheckLogEntry>): ErrorCheckLogEntry {
  return {
    at: "2026-12-02T03:00:00.000Z",
    level: "info",
    source: "alarm",
    message: "1 error day",
    ...overrides,
  };
}

function fakes(entries: readonly ErrorCheckLogEntry[] = []): DebugDeps {
  return {
    storage: {
      getErrorCheck: vi
        .fn<DebugDeps["storage"]["getErrorCheck"]>()
        .mockResolvedValue({ enabled: true, timecardUrl: TIMECARD_URL, errorWork: [] }),
    },
    log: {
      read: vi.fn<DebugDeps["log"]["read"]>().mockResolvedValue(entries),
      clear: vi.fn<DebugDeps["log"]["clear"]>().mockResolvedValue(undefined),
      onChanged: vi.fn<DebugDeps["log"]["onChanged"]>().mockReturnValue(() => {}),
    },
    alarms: { nextRun: vi.fn<DebugDeps["alarms"]["nextRun"]>().mockResolvedValue(null) },
    permissions: {
      hasOrigins: vi.fn<DebugDeps["permissions"]["hasOrigins"]>().mockResolvedValue(true),
    },
    action: { getBadgeText: vi.fn<DebugDeps["action"]["getBadgeText"]>().mockResolvedValue("1") },
    messaging: {
      sendMessage: vi.fn<DebugDeps["messaging"]["sendMessage"]>().mockResolvedValue(undefined),
    },
    copyText: vi.fn<DebugDeps["copyText"]>().mockResolvedValue(undefined),
  };
}

function logLines(): string[] {
  const log = defined(screen.getByRole("heading", { name: "ログ（新しい順）" }).parentElement);
  return within(log)
    .queryAllByRole("listitem")
    .map((item) => item.textContent);
}

describe("DebugPage", () => {
  test("shows the state the check works from, with the session token hidden", async () => {
    expect.hasAssertions();
    render(<DebugPage deps={fakes()} />);
    await expect(screen.findByText("ON")).resolves.toBeDefined();
    expect(screen.getByText("予定なし")).toBeDefined();
    expect(screen.getByText("あり")).toBeDefined();
    expect(
      screen.getByText(
        "https://s2.ta.kingoftime.jp/admin/abcd…mnop?page_id=/working/monthly_individual_working_list",
      ),
    ).toBeDefined();
  });

  test("lists the log newest first", async () => {
    expect.hasAssertions();
    render(
      <DebugPage
        deps={fakes([
          entry({ message: "古い" }),
          entry({ at: "2026-12-02T03:15:00.000Z", level: "error", message: "新しい" }),
        ])}
      />,
    );
    await screen.findByText("新しい");
    expect(logLines().map((line) => line.includes("新しい"))).toStrictEqual([true, false]);
  });

  test("adds lines as the background writes them", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<DebugPage deps={deps} />);
    await screen.findByText("まだ何も記録されていません");
    const handler = defined(vi.mocked(deps.log.onChanged).mock.calls[0]?.[0]);
    act(() => {
      handler([entry({ message: "届いた" })]);
    });
    await expect(screen.findByText("届いた")).resolves.toBeDefined();
  });

  test("the run button asks the background for one check", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<DebugPage deps={deps} />);
    await userEvent.click(screen.getByRole("button", { name: "今すぐ確かめる" }));
    expect(deps.messaging.sendMessage).toHaveBeenCalledWith({ type: "kotdiff-error-check-run" });
  });

  test("copies one line with its time and what started it", async () => {
    expect.hasAssertions();
    const deps = fakes([entry({ level: "error", message: "No timecard URL yet" })]);
    render(<DebugPage deps={deps} />);
    await userEvent.click(await screen.findByRole("button", { name: "この行をコピー" }));
    expect(deps.copyText).toHaveBeenCalledWith(
      expect.stringMatching(/^\d\d\/\d\d \d\d:\d\d:\d\d\talarm\tNo timecard URL yet$/u),
    );
  });

  test("copies the whole log newest first", async () => {
    expect.hasAssertions();
    const deps = fakes([
      entry({ message: "古い" }),
      entry({ at: "2026-12-02T03:15:00.000Z", message: "新しい" }),
    ]);
    render(<DebugPage deps={deps} />);
    await screen.findByText("新しい");
    await userEvent.click(screen.getByRole("button", { name: "ログをコピー" }));
    const text = defined(vi.mocked(deps.copyText).mock.calls[0]?.[0]);
    expect(text.split("\n").map((line) => line.split("\t")[2])).toStrictEqual(["新しい", "古い"]);
    await expect(screen.findByRole("button", { name: "コピーしました" })).resolves.toBeDefined();
  });

  test("the clear button empties the log", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<DebugPage deps={deps} />);
    await userEvent.click(screen.getByRole("button", { name: "ログを消す" }));
    expect(deps.log.clear).toHaveBeenCalledTimes(1);
  });
});
