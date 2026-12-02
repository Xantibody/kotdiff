import { describe, expect, test, vi } from "vite-plus/test";
import { defined } from "../test-utils";
import { createErrorCheckService, ERROR_CHECK_ALARM } from "./ErrorCheckService";
import type { ErrorCheckDeps } from "./ErrorCheckService";
import type { ErrorCheckSettings } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { TimecardCheck } from "../domain/value-objects/TimecardCheck";

vi.setConfig({ testTimeout: 5000 });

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
      getErrorCheck: vi
        .fn<ErrorCheckDeps["storage"]["getErrorCheck"]>()
        .mockResolvedValue({ enabled: false, timecardUrl: null, ...options.settings }),
      setErrorCheckEnabled: vi
        .fn<ErrorCheckDeps["storage"]["setErrorCheckEnabled"]>()
        .mockResolvedValue(undefined),
      setTimecardUrl: vi
        .fn<ErrorCheckDeps["storage"]["setTimecardUrl"]>()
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
      sendMessage: vi.fn<ErrorCheckDeps["messaging"]["sendMessage"]>().mockResolvedValue(undefined),
      getExtensionUrl: vi.fn<ErrorCheckDeps["messaging"]["getExtensionUrl"]>(),
    },
    timecard: fakeTimecard(
      options.check === undefined ? { kind: "checked", errorDays: 2 } : options.check,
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
    receive(deps, { type: "kotdiff-timecard-viewed", timecardUrl: TIMECARD_URL, errorDays: 1 });
    await settle();
    expect(deps.storage.setTimecardUrl).toHaveBeenCalledWith(TIMECARD_URL);
    expect(deps.action.setBadge).toHaveBeenCalledWith(expect.objectContaining({ text: "1" }));
  });

  test("restarts the alarm and checks once when the browser starts", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true, timecardUrl: TIMECARD_URL } });
    await createErrorCheckService(deps).onStartup();
    expect(deps.alarms.ensure).toHaveBeenCalledWith(ERROR_CHECK_ALARM, 15);
    expect(deps.timecard.check).toHaveBeenCalledWith(TIMECARD_URL, NOW);
  });

  test("does nothing on browser start while the check is off", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: false, timecardUrl: TIMECARD_URL } });
    await createErrorCheckService(deps).onStartup();
    expect(deps.alarms.ensure).not.toHaveBeenCalled();
    expect(deps.timecard.check).not.toHaveBeenCalled();
  });
});
