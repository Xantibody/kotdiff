import { isDashboardData } from "../../types";
import type { DashboardData } from "../../types";

// Result of looking at this month's timecard, on the page the user opened or fetched in the background
export type TimecardCheck =
  // errorWork: one line per error day, saying which punch is wrong
  // dashboard: the month for the dashboard and the popup, when the timecard is this month's.
  // Absent when the page the user opened saves it itself
  | {
      readonly kind: "checked";
      readonly errorWork: readonly string[];
      readonly dashboard?: DashboardData;
    }
  // page: what came back instead of the timecard, so the debug page can show it. Absent when
  // nothing was fetched
  | { readonly kind: "loggedOut"; readonly page?: CheckedPage };

export interface CheckedPage {
  readonly title: string;
  readonly url: string;
}

export function isTextList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isCheckedPage(value: unknown): value is CheckedPage {
  return (
    typeof value === "object" &&
    value !== null &&
    "title" in value &&
    typeof value.title === "string" &&
    "url" in value &&
    typeof value.url === "string"
  );
}

// Messages between extension contexts arrive as unknown values
export function isTimecardCheck(value: unknown): value is TimecardCheck {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return false;
  }
  if (value.kind === "loggedOut") {
    return !("page" in value) || isCheckedPage(value.page);
  }
  return (
    value.kind === "checked" &&
    "errorWork" in value &&
    isTextList(value.errorWork) &&
    (!("dashboard" in value) || isDashboardData(value.dashboard))
  );
}
