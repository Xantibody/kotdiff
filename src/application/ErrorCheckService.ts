import type { ActionPort } from "../infrastructure/chrome/ports/ActionPort";
import type { AlarmsPort } from "../infrastructure/chrome/ports/AlarmsPort";
import type { ErrorCheckLogPort } from "../infrastructure/chrome/ports/ErrorCheckLogPort";
import type { ErrorCheckStoragePort } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import type { StoragePort } from "../infrastructure/chrome/ports/StoragePort";
import type { TimecardCheckPort } from "../infrastructure/chrome/ports/TimecardCheckPort";
import type { CheckedPage, TimecardCheck } from "../domain/value-objects/TimecardCheck";
import { ERROR_CHECK_ALARM } from "../infrastructure/chrome/constants";
import { errorBadge } from "./ErrorBadge";
import {
  isErrorCheckRunMessage,
  isErrorCheckSwitchMessage,
  isPageLogMessage,
  isTimecardViewedMessage,
} from "./types";

const CHECK_INTERVAL_MINUTES = 15;

export interface ErrorCheckDeps {
  readonly storage: ErrorCheckStoragePort;
  readonly dashboard: Pick<StoragePort, "setDashboardData">;
  readonly alarms: Pick<AlarmsPort, "ensure" | "clear" | "onAlarm">;
  readonly action: Pick<ActionPort, "setBadge">;
  readonly messaging: Pick<MessagingPort, "onMessage">;
  readonly timecard: TimecardCheckPort;
  readonly log: Pick<ErrorCheckLogPort, "append">;
  readonly now: () => Date;
}

export interface ErrorCheckServiceInstance {
  readonly init: () => void;
  readonly onStartup: () => Promise<void>;
  readonly onInstalled: () => Promise<void>;
}

// What started a check, as the debug page shows it. The log is written in English: it reads
// like console output, and short English lines read better there than clipped Japanese
const SOURCE = {
  alarm: "alarm",
  switchOn: "turned on",
  debug: "run now",
  startup: "browser start",
  installed: "installed",
  page: "KOT page",
  popup: "popup",
} as const;

// The days are listed in the banner's Japanese wording, so the line matches what KOT's page shows
function checkedMessage(errorWork: readonly string[]): string {
  if (errorWork.length === 0) {
    return "No error days";
  }
  const count = errorWork.length === 1 ? "1 error day" : `${errorWork.length} error days`;
  return `${count}: ${errorWork.join(" / ")}`;
}

function loggedOutMessage(page: CheckedPage | undefined): string {
  const message = "Got the login page. Log in to KOT to resume";
  return page === undefined ? message : `${message} (got "${page.title}" from ${page.url})`;
}

// Shows the error days of this month's timecard on the toolbar icon: from the KOT page
// the user opens, and every 15 minutes from the background once the user turns it on.
// Each step is written to the log the debug page shows
export function createErrorCheckService(deps: ErrorCheckDeps): ErrorCheckServiceInstance {
  const { storage, alarms, action, messaging, timecard } = deps;

  async function log(level: "info" | "error", source: string, message: string): Promise<void> {
    await deps.log.append({ at: deps.now().toISOString(), level, source, message });
  }

  // The badge shows the count; the popup lists the days and, from the month, the time left
  async function show(check: TimecardCheck): Promise<void> {
    await action.setBadge(errorBadge(check));
    if (check.kind !== "checked") {
      return;
    }
    await storage.setErrorWork(check.errorWork);
    if (check.dashboard !== undefined) {
      await deps.dashboard.setDashboardData(check.dashboard);
    }
  }

  async function checkNow(source: string): Promise<void> {
    const { timecardUrl } = await storage.getErrorCheck();
    // The URL comes from a KOT page the user opened; until then there is nothing to fetch
    if (timecardUrl === null) {
      await show({ kind: "loggedOut" });
      await log("error", source, "No timecard URL yet. Open this month's timecard on KOT once");
      return;
    }
    let check: TimecardCheck;
    try {
      check = await timecard.check(timecardUrl, deps.now());
    } catch (error) {
      // Offline or the permission was removed: keep the last badge instead of guessing
      console.error("[kotdiff] timecard check failed", error);
      const reason = error instanceof Error ? error.message : String(error);
      await log("error", source, `Fetch failed, badge left as it was: ${reason}`);
      return;
    }
    await show(check);
    await (check.kind === "loggedOut"
      ? log("error", source, loggedOutMessage(check.page))
      : log("info", source, checkedMessage(check.errorWork)));
  }

  async function turnOn(): Promise<void> {
    await storage.setErrorCheckEnabled(true);
    await alarms.ensure(ERROR_CHECK_ALARM, CHECK_INTERVAL_MINUTES);
    await checkNow(SOURCE.switchOn);
  }

  async function turnOff(): Promise<void> {
    await storage.setErrorCheckEnabled(false);
    await alarms.clear(ERROR_CHECK_ALARM);
    await log("info", SOURCE.popup, "Notification turned off");
  }

  // Brings the check back after the alarm and the badge were lost, when the user had it on
  async function resume(source: string): Promise<void> {
    const { enabled } = await storage.getErrorCheck();
    if (!enabled) {
      return;
    }
    await alarms.ensure(ERROR_CHECK_ALARM, CHECK_INTERVAL_MINUTES);
    await checkNow(source);
  }

  async function handleMessage(msg: unknown): Promise<void> {
    if (isErrorCheckSwitchMessage(msg)) {
      await (msg.enabled ? turnOn() : turnOff());
      return;
    }
    if (isPageLogMessage(msg)) {
      await log(msg.level, SOURCE.page, msg.message);
      return;
    }
    if (isErrorCheckRunMessage(msg)) {
      await checkNow(SOURCE.debug);
      return;
    }
    if (!isTimecardViewedMessage(msg)) {
      return;
    }
    await show({ kind: "checked", errorWork: msg.errorWork });
    await log("info", SOURCE.page, checkedMessage(msg.errorWork));
    if (msg.timecardUrl === null) {
      // The background check cannot fetch with this page's address. That is only a problem
      // when no earlier page gave one; the address says which KOT page it was
      const { timecardUrl: saved } = await storage.getErrorCheck();
      await (saved === null
        ? log(
            "error",
            SOURCE.page,
            `This page's URL does not open the timecard again: ${msg.pageUrl}`,
          )
        : log(
            "info",
            SOURCE.page,
            `Kept the saved timecard URL. This page's URL does not open the timecard: ${msg.pageUrl}`,
          ));
      return;
    }
    await storage.setTimecardUrl(msg.timecardUrl);
  }

  return {
    init() {
      alarms.onAlarm((name) => {
        if (name === ERROR_CHECK_ALARM) {
          checkNow(SOURCE.alarm).catch(console.error);
        }
      });
      messaging.onMessage((msg) => {
        handleMessage(msg).catch(console.error);
      });
    },
    // The badge is not kept across browser restarts and alarms may be dropped, so both
    // are set again here
    async onStartup() {
      await resume(SOURCE.startup);
    },
    // Chrome drops an extension's alarms when it is updated, so an update would stop the
    // check until the next browser start
    async onInstalled() {
      await resume(SOURCE.installed);
    },
  };
}
