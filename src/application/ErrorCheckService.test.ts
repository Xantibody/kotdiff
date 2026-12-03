import { describe, expect, test, vi } from "vite-plus/test";
import { defined } from "../test-utils";
import { createErrorCheckService } from "./ErrorCheckService";
import { ERROR_CHECK_ALARM } from "../infrastructure/chrome/constants";
import type { ErrorCheckDeps } from "./ErrorCheckService";
import type { ErrorCheckSettings } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { TimecardCheck } from "../domain/value-objects/TimecardCheck";

vi.setConfig({ testTimeout: 5000 });

const DAY1 = "07/01（水） 09:00 出勤の退勤打刻がない";
const DAY2 = "07/02（木） 18:00 退勤の前に出勤打刻がない";
const TIMECARD_URL =
  "https://s2.ta.kingoftime.jp/admin/abc?page_id=/working/monthly_individual_working_list";
const NOW = new Date("2026-07-07T05:00:00Z");

interface FakeOptions {
  readonly settings?: Partial<ErrorCheckSettings>;
  // null makes the request fail, as when offline
  readonly check?: TimecardCheck | null;
}

function fakeTimecard(check: TimecardCheck | null): ErrorCheckDeps["timecard"] {
  const fn = vi.fn<ErrorCheckDeps["timecard"]["check"]>();
  if (check === null) {
    fn.mockRejectedValue(new Error("offline"));
  } else {
    fn.mockResolvedValue(check);
  }
  return { check: fn };
}

function fakes(options: FakeOptions = {}): ErrorCheckDeps {
  return {
    storage: {
      getErrorCheck: vi.fn<ErrorCheckDeps["storage"]["getErrorCheck"]>().mockResolvedValue({
        enabled: false,
        timecardUrl: null,
        errorWork: [],
        ...options.settings,
      }),
      setErrorCheckEnabled: vi
        .fn<ErrorCheckDeps["storage"]["setErrorCheckEnabled"]>()
        .mockResolvedValue(undefined),
      setTimecardUrl: vi
        .fn<ErrorCheckDeps["storage"]["setTimecardUrl"]>()
        .mockResolvedValue(undefined),
      setErrorWork: vi.fn<ErrorCheckDeps["storage"]["setErrorWork"]>().mockResolvedValue(undefined),
    },
    dashboard: {
      setDashboardData: vi
        .fn<ErrorCheckDeps["dashboard"]["setDashboardData"]>()
        .mockResolvedValue(undefined),
    },
    alarms: {
      ensure: vi.fn<ErrorCheckDeps["alarms"]["ensure"]>().mockResolvedValue(undefined),
      clear: vi.fn<ErrorCheckDeps["alarms"]["clear"]>().mockResolvedValue(undefined),
      onAlarm: vi.fn<ErrorCheckDeps["alarms"]["onAlarm"]>(),
    },
    action: {
      setBadge: vi.fn<ErrorCheckDeps["action"]["setBadge"]>().mockResolvedValue(undefined),
    },
    messaging: {
      onMessage: vi.fn<ErrorCheckDeps["messaging"]["onMessage"]>(),
    },
    log: {
      append: vi.fn<ErrorCheckDeps["log"]["append"]>().mockResolvedValue(undefined),
    },
    timecard: fakeTimecard(
      options.check === undefined ? { kind: "checked", errorWork: [DAY1, DAY2] } : options.check,
    ),
    now: () => NOW,
  };
}

// Lets the promise chains started by a listener finish before the test looks at the fakes
async function settle(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function fireAlarm(deps: ErrorCheckDeps): void {
  defined(vi.mocked(deps.alarms.onAlarm).mock.calls[0]?.[0])(ERROR_CHECK_ALARM);
}

function receive(deps: ErrorCheckDeps, msg: unknown): void {
  defined(vi.mocked(deps.messaging.onMessage).mock.calls[0]?.[0])(msg);
}

function viewed(timecardUrl: string | null, errorWork: readonly string[]): unknown {
  return {
    type: "kotdiff-timecard-viewed",
    timecardUrl,
    pageUrl: timecardUrl ?? "https://s2.ta.kingoftime.jp/independent/x",
    errorWork,
  };
}

function logged(deps: ErrorCheckDeps): unknown[] {
  return vi.mocked(deps.log.append).mock.calls.flat();
}

describe("ErrorCheckService", () => {
  test("turning the check on from the popup starts the alarm and checks at once", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { timecardUrl: TIMECARD_URL } });
    createErrorCheckService(deps).init();
    receive(deps, { type: "kotdiff-error-check-switch", enabled: true });
    await settle();
    expect(deps.storage.setErrorCheckEnabled).toHaveBeenCalledWith(true);
    expect(deps.alarms.ensure).toHaveBeenCalledWith(ERROR_CHECK_ALARM, 15);
    expect(deps.timecard.check).toHaveBeenCalledWith(TIMECARD_URL, NOW);
    expect(deps.action.setBadge).toHaveBeenCalledWith(expect.objectContaining({ text: "2" }));
  });

  test("turning the check off from the popup stops the alarm", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true } });
    createErrorCheckService(deps).init();
    receive(deps, { type: "kotdiff-error-check-switch", enabled: false });
    await settle();
    expect(deps.storage.setErrorCheckEnabled).toHaveBeenCalledWith(false);
    expect(deps.alarms.clear).toHaveBeenCalledWith(ERROR_CHECK_ALARM);
  });

  test("ignores other messages", async () => {
    expect.hasAssertions();
    const deps = fakes();
    createErrorCheckService(deps).init();
    receive(deps, { type: "kotdiff-open-dashboard" });
    await settle();
    expect(deps.storage.setErrorCheckEnabled).not.toHaveBeenCalled();
    expect(deps.action.setBadge).not.toHaveBeenCalled();
  });

  test("each alarm checks the timecard and shows its error days", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true, timecardUrl: TIMECARD_URL } });
    createErrorCheckService(deps).init();
    fireAlarm(deps);
    await settle();
    expect(deps.action.setBadge).toHaveBeenCalledWith(expect.objectContaining({ text: "2" }));
    // The popup lists them
    expect(deps.storage.setErrorWork).toHaveBeenCalledWith([DAY1, DAY2]);
  });

  test("saves the month a check read for the dashboard and the popup", async () => {
    expect.hasAssertions();
    const dashboard = { rows: [], leaveBalances: [], generatedAt: NOW.toISOString() };
    const deps = fakes({
      settings: { timecardUrl: TIMECARD_URL },
      check: { kind: "checked", errorWork: [], dashboard },
    });
    createErrorCheckService(deps).init();
    fireAlarm(deps);
    await settle();
    expect(deps.dashboard.setDashboardData).toHaveBeenCalledWith(dashboard);
  });

  test("a check of another month's page leaves the dashboard as it was", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { timecardUrl: TIMECARD_URL } });
    createErrorCheckService(deps).init();
    fireAlarm(deps);
    await settle();
    expect(deps.dashboard.setDashboardData).not.toHaveBeenCalled();
  });

  test("shows the logged-out badge before any KOT page was opened", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true } });
    createErrorCheckService(deps).init();
    fireAlarm(deps);
    await settle();
    expect(deps.timecard.check).not.toHaveBeenCalled();
    expect(deps.action.setBadge).toHaveBeenCalledWith(expect.objectContaining({ text: "?" }));
  });

  test("keeps the badge when the request fails", async () => {
    expect.hasAssertions();
    const deps = fakes({
      settings: { enabled: true, timecardUrl: TIMECARD_URL },
      check: null,
    });
    vi.spyOn(console, "error").mockReturnValue(undefined);
    createErrorCheckService(deps).init();
    fireAlarm(deps);
    await settle();
    expect(deps.action.setBadge).not.toHaveBeenCalled();
  });

  test("opening the timecard saves its URL and shows its error days", async () => {
    expect.hasAssertions();
    const deps = fakes();
    createErrorCheckService(deps).init();
    receive(deps, viewed(TIMECARD_URL, [DAY1]));
    await settle();
    expect(deps.storage.setTimecardUrl).toHaveBeenCalledWith(TIMECARD_URL);
    expect(deps.action.setBadge).toHaveBeenCalledWith(expect.objectContaining({ text: "1" }));
    expect(deps.storage.setErrorWork).toHaveBeenCalledWith([DAY1]);
  });

  test("a KOT page without a session token keeps the saved URL", async () => {
    expect.hasAssertions();
    const deps = fakes();
    createErrorCheckService(deps).init();
    receive(deps, viewed(null, [DAY1]));
    await settle();
    expect(deps.storage.setTimecardUrl).not.toHaveBeenCalled();
    expect(deps.action.setBadge).toHaveBeenCalledWith(expect.objectContaining({ text: "1" }));
  });

  describe("log", () => {
    test("writes each check's result with what started it", async () => {
      expect.hasAssertions();
      const deps = fakes({ settings: { enabled: true, timecardUrl: TIMECARD_URL } });
      createErrorCheckService(deps).init();
      fireAlarm(deps);
      await settle();
      expect(logged(deps)).toStrictEqual([
        {
          at: "2026-07-07T05:00:00.000Z",
          level: "info",
          source: "alarm",
          message: `2 error days: ${DAY1} / ${DAY2}`,
        },
      ]);
    });

    test("one error day and a month without any are worded as such", async () => {
      expect.hasAssertions();
      const deps = fakes();
      createErrorCheckService(deps).init();
      receive(deps, viewed(TIMECARD_URL, [DAY1]));
      receive(deps, viewed(TIMECARD_URL, []));
      await settle();
      expect(logged(deps)).toStrictEqual([
        expect.objectContaining({ source: "KOT page", message: `1 error day: ${DAY1}` }),
        expect.objectContaining({ source: "KOT page", message: "No error days" }),
      ]);
    });

    // KOT returns to the timecard by a form after an edit, and that page's URL has no query
    test("a KOT page whose URL cannot be fetched keeps the saved URL without an error", async () => {
      expect.hasAssertions();
      const deps = fakes({ settings: { timecardUrl: TIMECARD_URL } });
      createErrorCheckService(deps).init();
      receive(deps, viewed(null, []));
      await settle();
      expect(deps.storage.setTimecardUrl).not.toHaveBeenCalled();
      expect(logged(deps).at(-1)).toStrictEqual(
        expect.objectContaining({
          level: "info",
          message:
            "Kept the saved timecard URL. This page's URL does not open the timecard: https://s2.ta.kingoftime.jp/independent/x",
        }),
      );
    });

    test("a KOT page without a session token says which page it was", async () => {
      expect.hasAssertions();
      const deps = fakes();
      createErrorCheckService(deps).init();
      receive(deps, viewed(null, []));
      await settle();
      expect(logged(deps)).toContainEqual(
        expect.objectContaining({
          level: "error",
          message:
            "This page's URL does not open the timecard again: https://s2.ta.kingoftime.jp/independent/x",
        }),
      );
    });

    test("a missing URL, a login page and a failed request are errors", async () => {
      expect.hasAssertions();
      vi.spyOn(console, "error").mockReturnValue(undefined);
      const noUrl = fakes();
      const loggedOut = fakes({
        settings: { timecardUrl: TIMECARD_URL },
        check: { kind: "loggedOut" },
      });
      const failed = fakes({ settings: { timecardUrl: TIMECARD_URL }, check: null });
      for (const deps of [noUrl, loggedOut, failed]) {
        createErrorCheckService(deps).init();
        fireAlarm(deps);
      }
      await settle();
      expect([...logged(noUrl), ...logged(loggedOut), ...logged(failed)]).toStrictEqual([
        expect.objectContaining({
          level: "error",
          message: expect.stringContaining("No timecard URL yet"),
        }),
        expect.objectContaining({
          level: "error",
          message: expect.stringContaining("login page"),
        }),
        expect.objectContaining({ level: "error", message: expect.stringContaining("offline") }),
      ]);
    });

    test("names the page it got instead of the timecard", async () => {
      expect.hasAssertions();
      const deps = fakes({
        settings: { timecardUrl: TIMECARD_URL },
        check: {
          kind: "loggedOut",
          page: { title: "ログイン", url: "https://s2.ta.kingoftime.jp/admin/abcd…mnop" },
        },
      });
      createErrorCheckService(deps).init();
      fireAlarm(deps);
      await settle();
      expect(logged(deps).at(-1)).toStrictEqual(
        expect.objectContaining({
          message:
            'Got the login page. Log in to KOT to resume (got "ログイン" from https://s2.ta.kingoftime.jp/admin/abcd…mnop)',
        }),
      );
    });

    test("writes what a KOT page reports about a timecard it did not use", async () => {
      expect.hasAssertions();
      const deps = fakes();
      createErrorCheckService(deps).init();
      receive(deps, { type: "kotdiff-page-log", level: "info", message: "No row for today" });
      await settle();
      expect(logged(deps)).toStrictEqual([
        expect.objectContaining({ level: "info", source: "KOT page", message: "No row for today" }),
      ]);
      expect(deps.action.setBadge).not.toHaveBeenCalled();
    });

    test("the debug page runs one check right away", async () => {
      expect.hasAssertions();
      const deps = fakes({ settings: { timecardUrl: TIMECARD_URL } });
      createErrorCheckService(deps).init();
      receive(deps, { type: "kotdiff-error-check-run" });
      await settle();
      expect(deps.timecard.check).toHaveBeenCalledWith(TIMECARD_URL, NOW);
      expect(logged(deps)).toStrictEqual([expect.objectContaining({ source: "run now" })]);
    });

    test("turning the check off is written too", async () => {
      expect.hasAssertions();
      const deps = fakes({ settings: { enabled: true } });
      createErrorCheckService(deps).init();
      receive(deps, { type: "kotdiff-error-check-switch", enabled: false });
      await settle();
      expect(logged(deps)).toStrictEqual([
        expect.objectContaining({ message: "Notification turned off" }),
      ]);
    });
  });

  test("restarts the alarm and checks once when the browser starts", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true, timecardUrl: TIMECARD_URL } });
    await createErrorCheckService(deps).onStartup();
    expect(deps.alarms.ensure).toHaveBeenCalledWith(ERROR_CHECK_ALARM, 15);
    expect(deps.timecard.check).toHaveBeenCalledWith(TIMECARD_URL, NOW);
  });

  // Chrome drops the alarms when it updates an extension
  test("restarts the alarm and checks once after the extension is updated", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true, timecardUrl: TIMECARD_URL } });
    await createErrorCheckService(deps).onInstalled();
    expect(deps.alarms.ensure).toHaveBeenCalledWith(ERROR_CHECK_ALARM, 15);
    expect(deps.log.append).toHaveBeenCalledWith(expect.objectContaining({ source: "installed" }));
  });

  test("does nothing on browser start while the check is off", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: false, timecardUrl: TIMECARD_URL } });
    await createErrorCheckService(deps).onStartup();
    expect(deps.alarms.ensure).not.toHaveBeenCalled();
    expect(deps.timecard.check).not.toHaveBeenCalled();
  });
});
