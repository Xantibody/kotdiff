import { isTextList } from "../domain/value-objects/TimecardCheck";

export interface KotdiffMessage {
  readonly type: "kotdiff-open-dashboard";
}

export function isKotdiffMessage(msg: unknown): msg is KotdiffMessage {
  if (typeof msg !== "object" || msg === null || !("type" in msg)) {
    return false;
  }
  // "type" in msg の絞り込みにより msg.type へ直接アクセスできる
  return msg.type === "kotdiff-open-dashboard";
}

// Sent by the content script after it read this month's timecard
export interface TimecardViewedMessage {
  readonly type: "kotdiff-timecard-viewed";
  readonly timecardUrl: string | null;
  // The page's own address, with the session token hidden. Logged when no timecard URL
  // could be made from it
  readonly pageUrl: string;
  // One line per error day, as the banner lists them
  readonly errorWork: readonly string[];
}

export function isTimecardViewedMessage(msg: unknown): msg is TimecardViewedMessage {
  if (typeof msg !== "object" || msg === null || !("type" in msg)) {
    return false;
  }
  return (
    msg.type === "kotdiff-timecard-viewed" &&
    "timecardUrl" in msg &&
    (msg.timecardUrl === null || typeof msg.timecardUrl === "string") &&
    "pageUrl" in msg &&
    typeof msg.pageUrl === "string" &&
    "errorWork" in msg &&
    isTextList(msg.errorWork)
  );
}

// Sent by Chrome's background to the offscreen document, which can parse HTML
export interface CheckTimecardRequest {
  readonly type: "kotdiff-check-timecard";
  readonly url: string;
  readonly now: string;
}

export function isCheckTimecardRequest(msg: unknown): msg is CheckTimecardRequest {
  if (typeof msg !== "object" || msg === null || !("type" in msg)) {
    return false;
  }
  return (
    msg.type === "kotdiff-check-timecard" &&
    "url" in msg &&
    typeof msg.url === "string" &&
    "now" in msg &&
    typeof msg.now === "string"
  );
}

// The offscreen document's answer when the fetch failed. The reason is only visible in the
// offscreen document's own console unless it travels back to the background's log
export interface CheckTimecardFailure {
  readonly type: "kotdiff-check-timecard-failed";
  readonly reason: string;
}

export function isCheckTimecardFailure(msg: unknown): msg is CheckTimecardFailure {
  if (typeof msg !== "object" || msg === null || !("type" in msg)) {
    return false;
  }
  return (
    msg.type === "kotdiff-check-timecard-failed" &&
    "reason" in msg &&
    typeof msg.reason === "string"
  );
}

// Sent by the popup when the user flips the 15-minute check. The popup has already been
// given KOT access when it turns the check on
export interface ErrorCheckSwitchMessage {
  readonly type: "kotdiff-error-check-switch";
  readonly enabled: boolean;
}

export function isErrorCheckSwitchMessage(msg: unknown): msg is ErrorCheckSwitchMessage {
  if (typeof msg !== "object" || msg === null || !("type" in msg)) {
    return false;
  }
  return (
    msg.type === "kotdiff-error-check-switch" &&
    "enabled" in msg &&
    typeof msg.enabled === "boolean"
  );
}

// Sent by the debug page to run one check right away
export interface ErrorCheckRunMessage {
  readonly type: "kotdiff-error-check-run";
}

export function isErrorCheckRunMessage(msg: unknown): msg is ErrorCheckRunMessage {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "type" in msg &&
    msg.type === "kotdiff-error-check-run"
  );
}

// Sent by the content script when it read a timecard but did not report it, so the debug
// page can say why the badge was not updated from that page
export interface PageLogMessage {
  readonly type: "kotdiff-page-log";
  readonly level: "info" | "error";
  readonly message: string;
}

export function isPageLogMessage(msg: unknown): msg is PageLogMessage {
  if (typeof msg !== "object" || msg === null || !("type" in msg)) {
    return false;
  }
  return (
    msg.type === "kotdiff-page-log" &&
    "level" in msg &&
    (msg.level === "info" || msg.level === "error") &&
    "message" in msg &&
    typeof msg.message === "string"
  );
}
