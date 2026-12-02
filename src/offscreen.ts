// Chrome only: fetches the timecard and reads its error days for the service worker,
// which has no DOMParser
import { checkTimecardPage } from "./application/TimecardErrors";
import { isCheckTimecardRequest } from "./application/types";
import type { CheckTimecardFailure, CheckTimecardRequest } from "./application/types";
import type { TimecardCheck } from "./domain/value-objects/TimecardCheck";
import { TIMECARD_PORT_NAME } from "./infrastructure/chrome/constants";
import { fetchKotPage } from "./infrastructure/kot/KotTimecardFetcher";

// A failure keeps the last badge; its reason goes back so the debug page can show it
async function answer(
  request: CheckTimecardRequest,
): Promise<TimecardCheck | CheckTimecardFailure> {
  try {
    return checkTimecardPage(await fetchKotPage(request.url), new Date(request.now));
  } catch (error) {
    console.error("[kotdiff] timecard fetch failed", error);
    const reason = error instanceof Error ? error.message : String(error);
    return { type: "kotdiff-check-timecard-failed", reason };
  }
}

async function reply(
  port: Readonly<chrome.runtime.Port>,
  request: CheckTimecardRequest,
): Promise<void> {
  port.postMessage(await answer(request));
}

chrome.runtime.onConnect.addListener((port: Readonly<chrome.runtime.Port>) => {
  if (port.name !== TIMECARD_PORT_NAME) {
    return;
  }
  port.onMessage.addListener((msg: unknown) => {
    if (isCheckTimecardRequest(msg)) {
      void reply(port, msg);
    }
  });
});
