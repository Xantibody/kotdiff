import { isDateTextOnJstDay } from "../domain/value-objects/WorkDayDate";
import { getCell, getCellText } from "../infrastructure/kot/KotDomHelpers";
import type { KotSortIndex } from "../infrastructure/kot/types";

// Columns the diff cannot do without, with the names KOT shows for them.
// KOT lets the company choose the columns, so a page may lack them
const REQUIRED_COLUMNS: readonly (readonly [KotSortIndex, string])[] = [
  ["WORK_DAY", "日付"],
  ["ALL_WORK_MINUTE", "労働合計"],
];

// Names of the required columns no row has. A table without rows lacks nothing
export function missingColumns(rows: Iterable<Element>): string[] {
  const list = [...rows];
  if (list.length === 0) {
    return [];
  }
  return REQUIRED_COLUMNS.filter(([index]) =>
    list.every((row) => getCell(row, index) === null),
  ).map(([, label]) => label);
}

// Whether the table is this month's timecard: it has a row for today (JST).
// The dashboard and the badge keep one month, so another month's page must not replace it
export function isThisMonthTimecard(rows: Iterable<Element>, now: Date): boolean {
  return [...rows].some((row) => isDateTextOnJstDay(getCellText(row, "WORK_DAY"), now, 0));
}
