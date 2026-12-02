// Result of looking at this month's timecard, on the page the user opened or fetched in the background
export type TimecardCheck =
  | { readonly kind: "checked"; readonly errorDays: number }
  | { readonly kind: "loggedOut" };

// Messages between extension contexts arrive as unknown values
export function isTimecardCheck(value: unknown): value is TimecardCheck {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return false;
  }
  if (value.kind === "loggedOut") {
    return true;
  }
  return value.kind === "checked" && "errorDays" in value && typeof value.errorDays === "number";
}
