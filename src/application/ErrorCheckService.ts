import type { ActionPort } from "../infrastructure/chrome/ports/ActionPort";
import type { AlarmsPort } from "../infrastructure/chrome/ports/AlarmsPort";
import type {
  ContextMenuInfo,
  ContextMenusPort,
} from "../infrastructure/chrome/ports/ContextMenusPort";
import type { ErrorCheckStoragePort } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import type { PermissionsPort } from "../infrastructure/chrome/ports/PermissionsPort";
import type { TimecardCheckPort } from "../infrastructure/chrome/ports/TimecardCheckPort";
import type { TimecardCheck } from "../domain/value-objects/TimecardCheck";
import { errorBadge } from "./ErrorBadge";
import { isTimecardViewedMessage } from "./types";

export const ERROR_CHECK_MENU_ID = "error-check";
export const ERROR_CHECK_ALARM = "kotdiff-error-check";
const CHECK_INTERVAL_MINUTES = 15;
const KOT_ORIGINS = ["https://*.kingoftime.jp/*"];

export interface ErrorCheckDeps {
  readonly storage: ErrorCheckStoragePort;
  readonly alarms: AlarmsPort;
  readonly permissions: PermissionsPort;
  readonly contextMenus: ContextMenusPort;
  readonly action: ActionPort;
  readonly messaging: MessagingPort;
  readonly timecard: TimecardCheckPort;
  readonly now: () => Date;
}

export interface ErrorCheckServiceInstance {
  readonly init: () => void;
  readonly onInstalled: () => Promise<void>;
  readonly onStartup: () => Promise<void>;
}

// Shows the error days of this month's timecard on the toolbar icon: from the KOT page
// the user opens, and every 15 minutes from the background once the user turns it on
export function createErrorCheckService(deps: ErrorCheckDeps): ErrorCheckServiceInstance {
  const { storage, alarms, permissions, contextMenus, action, messaging, timecard } = deps;

  async function show(check: TimecardCheck): Promise<void> {
    await action.setBadge(errorBadge(check));
  }

  async function checkNow(): Promise<void> {
    const { timecardUrl } = await storage.getErrorCheck();
    // The URL comes from a KOT page the user opened; until then there is nothing to fetch
    if (timecardUrl === null) {
      await show({ kind: "loggedOut" });
      return;
    }
    let check: TimecardCheck;
    try {
      check = await timecard.check(timecardUrl, deps.now());
    } catch (error) {
      // Offline or the permission was removed: keep the last badge instead of guessing
      console.error("[kotdiff] timecard check failed", error);
      return;
    }
    await show(check);
  }

  async function turnOn(): Promise<void> {
    // AIDEV-NOTE: the browser accepts a permission request only during the menu click, so
    // nothing may be awaited before it
    const granted = await permissions.requestOrigins(KOT_ORIGINS);
    if (!granted) {
      await contextMenus.setChecked(ERROR_CHECK_MENU_ID, false);
      return;
    }
    await storage.setErrorCheckEnabled(true);
    await alarms.ensure(ERROR_CHECK_ALARM, CHECK_INTERVAL_MINUTES);
    await checkNow();
  }

  async function turnOff(): Promise<void> {
    await storage.setErrorCheckEnabled(false);
    await alarms.clear(ERROR_CHECK_ALARM);
  }

  async function handleMenuClick(info: ContextMenuInfo): Promise<void> {
    if (info.menuItemId !== ERROR_CHECK_MENU_ID) {
      return;
    }
    await (info.checked === true ? turnOn() : turnOff());
  }

  async function handleMessage(msg: unknown): Promise<void> {
    if (!isTimecardViewedMessage(msg)) {
      return;
    }
    if (msg.timecardUrl !== null) {
      await storage.setTimecardUrl(msg.timecardUrl);
    }
    await show({ kind: "checked", errorDays: msg.errorDays });
  }

  return {
    init() {
      contextMenus.onClicked((info) => {
        handleMenuClick(info).catch(console.error);
      });
      alarms.onAlarm((name) => {
        if (name === ERROR_CHECK_ALARM) {
          checkNow().catch(console.error);
        }
      });
      messaging.onMessage((msg) => {
        handleMessage(msg).catch(console.error);
      });
    },
    async onInstalled() {
      const { enabled } = await storage.getErrorCheck();
      contextMenus.create({
        id: ERROR_CHECK_MENU_ID,
        title: "15 分おきに KOT のエラー勤務を確かめる",
        type: "checkbox",
        checked: enabled,
        contexts: [chrome.contextMenus.ContextType.ACTION],
      });
    },
    // The badge is not kept across browser restarts and alarms may be dropped, so both
    // are set again here
    async onStartup() {
      const { enabled } = await storage.getErrorCheck();
      if (!enabled) {
        return;
      }
      await alarms.ensure(ERROR_CHECK_ALARM, CHECK_INTERVAL_MINUTES);
      await checkNow();
    },
  };
}
