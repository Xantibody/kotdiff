import type { DashboardData, DashboardRow } from "../types";
import { accumulateRows } from "../domain/aggregates/WorkMonth";
import type { RowInput } from "../domain/aggregates/WorkMonth";
import { DEFAULT_EXPECTED_HOURS } from "../domain/constants";
import {
  calcClockOutTarget,
  calcEstimatedWorkTime,
  isOvernightShiftOngoing,
} from "../domain/value-objects/InProgressWork";
import type { InProgressRowData } from "../domain/value-objects/InProgressWork";
import {
  asDecimalHours,
  nowAsDecimalHours,
  parseTimeRecord,
} from "../domain/value-objects/TimeRecord";
import type { DecimalHours } from "../domain/value-objects/TimeRecord";
import { isDateTextBeforeJstDay, isDateTextOnJstDay } from "../domain/value-objects/WorkDayDate";
import { formatClockOutTime } from "../domain/value-objects/WorkDuration";
import { buildBannerData } from "./BannerInfo";
import type { BannerData } from "./BannerInfo";

function parseTimes(texts: readonly string[]): DecimalHours[] {
  return texts.flatMap((text) => {
    const time = parseTimeRecord(text);
    return time === null ? [] : [asDecimalHours(time)];
  });
}

// The punches of a shift still open when the month was saved. The saved month cannot tell
// whether the user has clocked out since, so a shift open then counts as open now. The days
// follow the timecard page (KotDomHelpers): today's row, or yesterday's when it has the last
// clock-in and is short enough to be a night shift rather than a forgotten clock-out (issue #46)
function openShiftOf(
  row: DashboardRow,
  hasLastClockIn: boolean,
  now: Date,
): InProgressRowData | null {
  if (!row.working || row.actual !== null || row.endTime !== null || row.startTime === null) {
    return null;
  }
  const startTime = parseTimeRecord(row.startTime);
  if (startTime === null) {
    return null;
  }
  const today = isDateTextOnJstDay(row.date, now, 0);
  const lastNight =
    hasLastClockIn &&
    isDateTextOnJstDay(row.date, now, -1) &&
    isOvernightShiftOngoing(startTime, nowAsDecimalHours(now));
  if (!today && !lastNight) {
    return null;
  }
  const restStarts = parseTimes(row.breakStarts);
  const restEnds = parseTimes(row.breakEnds);
  return {
    startTime: asDecimalHours(startTime),
    restStarts,
    restEnds,
    isOnBreak: restStarts.length > restEnds.length,
  };
}

// The banner's values from the saved month, as of the moment the popup opens
export function buildPopupBannerData(data: DashboardData, now: Date): BannerData {
  const nowHours = nowAsDecimalHours(now);
  let clockOutTarget: BannerData["clockOutTarget"] = null;
  let cumulativeDiffBase = 0;

  const lastClockIn = data.rows.findLastIndex((row) => row.startTime !== null);

  const rowInputs: RowInput[] = data.rows.map((row, index) => {
    const past = isDateTextBeforeJstDay(row.date, now);
    const openShift = openShiftOf(row, index === lastClockIn, now);
    if (openShift === null) {
      if (row.actual !== null && row.working) {
        cumulativeDiffBase += row.actual - DEFAULT_EXPECTED_HOURS;
      }
      return {
        actual: row.actual,
        fixedWork: row.fixedWork,
        working: row.working,
        inProgress: null,
        past,
      };
    }
    const estimated = calcEstimatedWorkTime(openShift, nowHours);
    const target = calcClockOutTarget(
      cumulativeDiffBase,
      estimated.workTime,
      nowHours,
      DEFAULT_EXPECTED_HOURS,
    );
    clockOutTarget = {
      remainingHours: target.remainingHours,
      targetLabel: formatClockOutTime(target.targetTime, now),
    };
    return {
      actual: row.actual,
      fixedWork: row.fixedWork,
      working: row.working,
      inProgress: { estimatedWorkTime: estimated.workTime, status: estimated.status },
      past,
    };
  });

  return buildBannerData(accumulateRows(rowInputs), data.statutoryOvertime ?? null, clockOutTarget);
}
