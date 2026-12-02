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
  readonly errorDays: number;
}

export function isTimecardViewedMessage(msg: unknown): msg is TimecardViewedMessage {
  if (typeof msg !== "object" || msg === null || !("type" in msg)) {
    return false;
  }
  return (
    msg.type === "kotdiff-timecard-viewed" &&
    "timecardUrl" in msg &&
    (msg.timecardUrl === null || typeof msg.timecardUrl === "string") &&
    "errorDays" in msg &&
    typeof msg.errorDays === "number"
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
