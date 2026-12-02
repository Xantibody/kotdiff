import { describe, expect, test, vi } from "vite-plus/test";
import { defined } from "../test-utils";
import {
  createErrorCheckService,
  ERROR_CHECK_ALARM,
  ERROR_CHECK_MENU_ID,
} from "./ErrorCheckService";
import type { ErrorCheckDeps } from "./ErrorCheckService";
import type { ErrorCheckSettings } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { TimecardCheck } from "../domain/value-objects/TimecardCheck";

vi.setConfig({ testTimeout: 5000 });

vi.stubGlobal("chrome", { contextMenus: { ContextType: { ACTION: "action" } } });

const TIMECARD_URL =
  "https://s2.ta.kingoftime.jp/admin/abc?page_id=/working/monthly_individual_working_list";
const NOW = new Date("2026-07-07T05:00:00Z");

interface FakeOptions {
  readonly settings?: Partial<ErrorCheckSettings>;
  readonly granted?: boolean;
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
    permissions: {
      requestOrigins: vi
        .fn<ErrorCheckDeps["permissions"]["requestOrigins"]>()
        .mockResolvedValue(options.granted ?? true),
    },
    contextMenus: {
      create: vi.fn<ErrorCheckDeps["contextMenus"]["create"]>(),
      setChecked: vi
        .fn<ErrorCheckDeps["contextMenus"]["setChecked"]>()
        .mockResolvedValue(undefined),
      onClicked: vi.fn<ErrorCheckDeps["contextMenus"]["onClicked"]>(),
    },
    action: {
      onClicked: vi.fn<ErrorCheckDeps["action"]["onClicked"]>(),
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

function clickMenu(deps: ErrorCheckDeps, checked?: boolean, id = ERROR_CHECK_MENU_ID): void {
  const handler = defined(vi.mocked(deps.contextMenus.onClicked).mock.calls[0]?.[0]);
  handler(checked === undefined ? { menuItemId: id } : { menuItemId: id, checked });
}

function fireAlarm(deps: ErrorCheckDeps): void {
  defined(vi.mocked(deps.alarms.onAlarm).mock.calls[0]?.[0])(ERROR_CHECK_ALARM);
}

function receive(deps: ErrorCheckDeps, msg: unknown): void {
  defined(vi.mocked(deps.messaging.onMessage).mock.calls[0]?.[0])(msg);
}

describe("ErrorCheckService", () => {
  test("adds the check to the icon menu with the saved state on install", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true } });
    await createErrorCheckService(deps).onInstalled();
    expect(deps.contextMenus.create).toHaveBeenCalledWith(
      expect.objectContaining({ id: ERROR_CHECK_MENU_ID, type: "checkbox", checked: true }),
    );
  });

  test("turning the check on asks for KOT access, starts the alarm and checks at once", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { timecardUrl: TIMECARD_URL } });
    createErrorCheckService(deps).init();
    clickMenu(deps, true);
    await settle();
    expect(deps.permissions.requestOrigins).toHaveBeenCalledWith(["https://*.kingoftime.jp/*"]);
    expect(deps.storage.setErrorCheckEnabled).toHaveBeenCalledWith(true);
    expect(deps.alarms.ensure).toHaveBeenCalledWith(ERROR_CHECK_ALARM, 15);
    expect(deps.timecard.check).toHaveBeenCalledWith(TIMECARD_URL, NOW);
    expect(deps.action.setBadge).toHaveBeenCalledWith(expect.objectContaining({ text: "2" }));
  });

  test("a declined permission leaves the check off and unticks the menu", async () => {
    expect.hasAssertions();
    const deps = fakes({ granted: false });
    createErrorCheckService(deps).init();
    clickMenu(deps, true);
    await settle();
    expect(deps.storage.setErrorCheckEnabled).not.toHaveBeenCalled();
    expect(deps.contextMenus.setChecked).toHaveBeenCalledWith(ERROR_CHECK_MENU_ID, false);
    expect(deps.alarms.ensure).not.toHaveBeenCalled();
  });

  test("turning the check off stops the alarm", async () => {
    expect.hasAssertions();
    const deps = fakes({ settings: { enabled: true } });
    createErrorCheckService(deps).init();
    clickMenu(deps, false);
    await settle();
    expect(deps.storage.setErrorCheckEnabled).toHaveBeenCalledWith(false);
    expect(deps.alarms.clear).toHaveBeenCalledWith(ERROR_CHECK_ALARM);
  });

  test("ignores clicks on other menu items", async () => {
    expect.hasAssertions();
    const deps = fakes();
    createErrorCheckService(deps).init();
    clickMenu(deps, undefined, "open-kot");
    await settle();
    expect(deps.permissions.requestOrigins).not.toHaveBeenCalled();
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
