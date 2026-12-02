import type { ErrorWorkDay } from "./BannerInfo";
import { detectTimeRecordErrors } from "../domain/services/TimeRecordErrorDetector";
import type { InProgressRowData } from "../domain/value-objects/InProgressWork";
import {
  isErrorWorkRow,
  readDayTimeRecords,
  getCellText,
  detectCrossMidnightInProgressRow,
  findLastClockInRow,
} from "../infrastructure/kot/KotDomHelpers";

export const TIMECARD_TABLE_SELECTOR = ".htBlock-adjastableTableF_inner > table";

export interface CrossMidnightRow {
  readonly row: Element;
  readonly data: InProgressRowData;
}

// 日跨ぎ勤務中とみなすのは最後に出勤打刻がある行のみ。後続の行（当日行）に
// 出勤打刻があれば前日行は退勤打刻忘れエラーであり、勤務継続中ではない。
export function findCrossMidnightRow(rows: Iterable<Element>, now: Date): CrossMidnightRow | null {
  const row = findLastClockInRow(rows);
  const data = row === null ? null : detectCrossMidnightInProgressRow(row, now);
  return row === null || data === null ? null : { row, data };
}

export function crossMidnightDataOf(
  ongoing: CrossMidnightRow | null,
  row: Element,
): InProgressRowData | null {
  return ongoing?.row === row ? ongoing.data : null;
}

// 日跨ぎ勤務中を除くエラー勤務は時間貯金に入らないので、日付と打刻の誤りを警告に使う (issue #45, #52)。
// どの行がエラーかは KOT の判定に従い、打刻の並びはその理由の説明に使う
export function collectErrorWork(
  rows: Iterable<Element>,
  ongoing: CrossMidnightRow | null,
): ErrorWorkDay[] {
  return [...rows]
    .filter((row) => row !== ongoing?.row && isErrorWorkRow(row))
    .map((row) => ({
      date: getCellText(row, "WORK_DAY"),
      errors: detectTimeRecordErrors(readDayTimeRecords(row)),
    }));
}
