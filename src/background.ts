import { createBackgroundService } from "./application/BackgroundService";
import { createErrorCheckService } from "./application/ErrorCheckService";
import { checkTimecardHtml } from "./application/TimecardErrors";
import { chromeStorageAdapter } from "./infrastructure/chrome/adapters/ChromeStorageAdapter";
import { chromeActionAdapter } from "./infrastructure/chrome/adapters/ChromeActionAdapter";
import { chromeTabsAdapter } from "./infrastructure/chrome/adapters/ChromeTabsAdapter";
import { chromeMessagingAdapter } from "./infrastructure/chrome/adapters/ChromeMessagingAdapter";
import { chromeContextMenusAdapter } from "./infrastructure/chrome/adapters/ChromeContextMenusAdapter";
import { chromeAlarmsAdapter } from "./infrastructure/chrome/adapters/ChromeAlarmsAdapter";
import { chromePermissionsAdapter } from "./infrastructure/chrome/adapters/ChromePermissionsAdapter";
import { chromeErrorCheckStorageAdapter } from "./infrastructure/chrome/adapters/ChromeErrorCheckStorageAdapter";
import { chromeOffscreenTimecardAdapter } from "./infrastructure/chrome/adapters/ChromeOffscreenTimecardAdapter";
import type { TimecardCheckPort } from "./infrastructure/chrome/ports/TimecardCheckPort";
import { fetchKotPage } from "./infrastructure/kot/KotTimecardFetcher";

const service = createBackgroundService(
  chromeStorageAdapter,
  chromeActionAdapter,
  chromeTabsAdapter,
  chromeMessagingAdapter,
  chromeContextMenusAdapter,
);

// Chrome's service worker has no DOMParser and reads the timecard in an offscreen document;
// Firefox's background page reads it here
const timecard: TimecardCheckPort =
  typeof DOMParser === "undefined"
    ? chromeOffscreenTimecardAdapter
    : { check: async (url, now) => checkTimecardHtml(await fetchKotPage(url), now) };

const errorCheck = createErrorCheckService({
  storage: chromeErrorCheckStorageAdapter,
  alarms: chromeAlarmsAdapter,
  permissions: chromePermissionsAdapter,
  contextMenus: chromeContextMenusAdapter,
  action: chromeActionAdapter,
  messaging: chromeMessagingAdapter,
  timecard,
  now: () => new Date(),
});

service.init();
errorCheck.init();

chrome.runtime.onInstalled.addListener(() => {
  service.onInstalled();
  errorCheck.onInstalled().catch(console.error);
});

chrome.runtime.onStartup.addListener(() => {
  errorCheck.onStartup().catch(console.error);
});
