// Result of looking at this month's timecard, on the page the user opened or fetched in the background
export type TimecardCheck =
  | { readonly kind: "checked"; readonly errorDays: number }
  // page: what came back instead of the timecard, so the debug page can show it. Absent when
  // nothing was fetched
  | { readonly kind: "loggedOut"; readonly page?: CheckedPage };

export interface CheckedPage {
  readonly title: string;
  readonly url: string;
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
  return value.kind === "checked" && "errorDays" in value && typeof value.errorDays === "number";
}
