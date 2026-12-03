import type { WorkDay } from "../domain/entities/WorkDay";
import type { LeaveBalance } from "../domain/value-objects/LeaveBalance";
import type { DashboardData } from "../types";
import { parseKotTable } from "../infrastructure/kot/KotTableParser";
import { scrapeLeaveBalances } from "../infrastructure/kot/LeaveBalanceScraper";
import { scrapeStatutoryOvertime } from "../infrastructure/kot/StatutoryOvertimeScraper";
import { rawRowsToWorkDays, workDayToDashboardRow } from "../infrastructure/kot/WorkDayMapper";

export function toStorageData(
  days: readonly WorkDay[],
  leaveBalances: readonly LeaveBalance[],
  generatedAt: string,
  statutoryOvertime: number | null = null,
): DashboardData {
  return {
    rows: days.map((day) => workDayToDashboardRow(day)),
    leaveBalances,
    generatedAt,
    statutoryOvertime,
  };
}

// The month on a timecard page, as the dashboard keeps it: the table body, and the leave and
// overtime summaries elsewhere on the page
export function readDashboardData(
  page: Document,
  tbody: HTMLTableSectionElement,
  now: Date,
): DashboardData {
  return toStorageData(
    rawRowsToWorkDays(parseKotTable(tbody), now),
    scrapeLeaveBalances(page),
    now.toISOString(),
    scrapeStatutoryOvertime(page),
  );
}
