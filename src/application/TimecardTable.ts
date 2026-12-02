import { isDateTextOnJstDay } from "../domain/value-objects/WorkDayDate";
import { getCellText } from "../infrastructure/kot/KotDomHelpers";

// Whether the table is this month's timecard: it has a row for today (JST).
// The dashboard and the badge keep one month, so another month's page must not replace it
export function isThisMonthTimecard(rows: Iterable<Element>, now: Date): boolean {
  return [...rows].some((row) => isDateTextOnJstDay(getCellText(row, "WORK_DAY"), now, 0));
}
