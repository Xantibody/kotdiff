import { isCheckTimecardFailure } from "../../../application/types";
import { isTimecardCheck } from "../../../domain/value-objects/TimecardCheck";
import type { TimecardCheck } from "../../../domain/value-objects/TimecardCheck";
import { TIMECARD_PORT_NAME } from "../constants";
import type { TimecardCheckPort } from "../ports/TimecardCheckPort";

const OFFSCREEN_PATH = "offscreen.html";

// AIDEV-NOTE: Chrome's service worker has no DOMParser, so the timecard is fetched and read
// in an offscreen document. Firefox's background page has DOMParser and does not use this
async function ensureOffscreenDocument(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (contexts.length > 0) {
    return;
  }
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [chrome.offscreen.Reason.DOM_PARSER],
    justification: "Read the error days from the fetched KING OF TIME timecard",
  });
}

// AIDEV-NOTE: a port, not runtime.sendMessage, carries the answer back. The reply to
// sendMessage needs the listener to return true, which the API's void type does not allow
async function ask(port: Readonly<chrome.runtime.Port>, request: object): Promise<unknown> {
  const answer = await new Promise<unknown>((resolve, reject) => {
    port.onMessage.addListener(resolve);
    port.onDisconnect.addListener(() => {
      reject(new Error("the offscreen document closed before answering"));
    });
    port.postMessage(request);
  });
  return answer;
}

export const chromeOffscreenTimecardAdapter = {
  async check(url: string, now: Date): Promise<TimecardCheck> {
    await ensureOffscreenDocument();
    const port = chrome.runtime.connect({ name: TIMECARD_PORT_NAME });
    try {
      const answer = await ask(port, {
        type: "kotdiff-check-timecard",
        url,
        now: now.toISOString(),
      });
      if (isCheckTimecardFailure(answer)) {
        throw new Error(answer.reason);
      }
      if (!isTimecardCheck(answer)) {
        throw new Error("the offscreen document could not read the timecard");
      }
      return answer;
    } finally {
      port.disconnect();
    }
  },
} satisfies TimecardCheckPort;
