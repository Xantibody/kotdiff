// Chrome only: fetches the timecard and reads its error days for the service worker,
// which has no DOMParser
import { checkTimecardHtml } from "./application/TimecardErrors";
import { isCheckTimecardRequest } from "./application/types";
import type { CheckTimecardRequest } from "./application/types";
import type { TimecardCheck } from "./domain/value-objects/TimecardCheck";
import { TIMECARD_PORT_NAME } from "./infrastructure/chrome/constants";
import { fetchKotPage } from "./infrastructure/kot/KotTimecardFetcher";

// null tells the background the request failed, which keeps the last badge
async function answer(request: CheckTimecardRequest): Promise<TimecardCheck | null> {
  try {
    const html = await fetchKotPage(request.url);
    return checkTimecardHtml(html, new Date(request.now));
  } catch (error) {
    console.error("[kotdiff] timecard fetch failed", error);
    return null;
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
