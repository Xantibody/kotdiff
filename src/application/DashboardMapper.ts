import type { WorkDay } from "../domain/entities/WorkDay";
import type { LeaveBalance } from "../domain/value-objects/LeaveBalance";
import type { DashboardData } from "../types";
import { workDayToDashboardRow } from "../infrastructure/kot/WorkDayMapper";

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
