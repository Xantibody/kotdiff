import { describe, expect, test, vi } from "vite-plus/test";

import { defined } from "../../test-utils";
import { accumulateRows, buildDashboardSummary } from "./WorkMonth";
import type { RowInput } from "./WorkMonth";
import type { DashboardData, DashboardRow } from "../../types";
import { asDecimalHours } from "../value-objects/TimeRecord";
import { DEFAULT_EXPECTED_HOURS } from "../constants";

vi.setConfig({ testTimeout: 5000 });

function dh(n: number) {
  return asDecimalHours(n);
}

function makeDashboardRow(overrides: Partial<DashboardRow> = {}): DashboardRow {
  return {
    date: "01/01（月）",
    dayType: "平日",
    isWeekend: false,
    actual: null,
    fixedWork: null,
    overtime: null,
    breakTime: null,
    startTime: null,
    endTime: null,
    breakStarts: [],
    breakEnds: [],
    schedule: null,
    working: true,
    nightOvertime: null,
    ...overrides,
  };
}

function makeData(
  rows: readonly DashboardRow[],
  leaveBalances: DashboardData["leaveBalances"] = [],
): DashboardData {
  return { rows, leaveBalances, generatedAt: "2026-03-16T00:00:00Z" };
}

// JST 2026-03-01 09:00: every March row below is today or later unless a test says otherwise
const MARCH_FIRST = new Date("2026-03-01T00:00:00Z");

function summarize(data: DashboardData): ReturnType<typeof buildDashboardSummary> {
  return buildDashboardSummary(data, MARCH_FIRST);
}

describe("accumulateRows", () => {
  test("all-rest days (working: false) are not counted", () => {
    const rows: RowInput[] = [
      { actual: null, fixedWork: null, working: false, inProgress: null, past: false },
      { actual: null, fixedWork: null, working: false, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    expect(result).toMatchObject({
      totalWorkDays: 0,
      workedDays: 0,
      remainingDays: 0,
      cumulativeDiff: 0,
      totalActual: 0,
      totalExpected: 0,
    });
  });

  test("mix of worked and unworked days", () => {
    const rows: RowInput[] = [
      { actual: 9, fixedWork: 8, working: true, inProgress: null, past: false },
      { actual: 7.5, fixedWork: 8, working: true, inProgress: null, past: false },
      { actual: null, fixedWork: null, working: false, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    expect(result).toMatchObject({
      totalWorkDays: 2,
      workedDays: 2,
      remainingDays: 0,
      cumulativeDiff: expect.closeTo(0.5),
      // day1: fixedWork=8, max(0, 9-8) = 1; day2: fixedWork=8, max(0, 7.5-8) = 0, total = 1
      overtimeDiff: expect.closeTo(1),
      totalActual: expect.closeTo(16.5),
      totalExpected: expect.closeTo(16),
    });
  });

  test("flex-time: fixedWork = actual = 9h yields overtimeDiff of 0 (no overtime beyond scheduled)", () => {
    const rows: RowInput[] = [
      { actual: 9, fixedWork: 9, working: true, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    // actual == fixedWork → no overtime above scheduled hours
    expect(result.overtimeDiff).toBeCloseTo(0);
  });

  test("overtimeDiff uses fixedWork threshold when provided", () => {
    const rows: RowInput[] = [
      { actual: 15, fixedWork: 12, working: true, inProgress: null, past: false }, // 3h overtime
      { actual: 11, fixedWork: 11, working: true, inProgress: null, past: false }, // 0h overtime
    ];
    const result = accumulateRows(rows);
    expect(result.overtimeDiff).toBeCloseTo(3);
  });

  test("overtimeDiff falls back to DEFAULT_EXPECTED_HOURS when fixedWork is null", () => {
    const rows: RowInput[] = [
      { actual: 9, fixedWork: null, working: true, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    // fallback: max(0, 9 - 8) = 1
    expect(result.overtimeDiff).toBeCloseTo(1);
  });

  test("in-progress day: estimated diff is returned separately, not in cumulativeDiff", () => {
    const rows: RowInput[] = [
      { actual: 9, fixedWork: 8, working: true, inProgress: null, past: false },
      {
        actual: null,
        fixedWork: 8,
        working: true,
        inProgress: { estimatedWorkTime: dh(3), status: "working" },
        past: false,
      },
    ];
    const result = accumulateRows(rows);
    expect(result).toMatchObject({
      cumulativeDiff: expect.closeTo(1),
      remainingDays: 1,
      inProgressEstimatedDiff: expect.closeTo(3 - 8),
      totalActual: expect.closeTo(9),
      workedDays: 1,
      totalWorkDays: 2,
    });
  });

  test("future working days count as remainingDays", () => {
    const rows: RowInput[] = [
      { actual: null, fixedWork: null, working: true, inProgress: null, past: false },
      { actual: null, fixedWork: null, working: true, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    expect(result.remainingDays).toBe(2);
    expect(result.totalWorkDays).toBe(2);
    expect(result.workedDays).toBe(0);
  });

  // A past working day left blank can no longer be worked, but the month still requires its hours
  test("a past blank working day is not a remaining day but stays in the required hours", () => {
    const rows: RowInput[] = [
      { actual: 9, fixedWork: 8, working: true, inProgress: null, past: true },
      { actual: null, fixedWork: null, working: true, inProgress: null, past: true },
      { actual: null, fixedWork: null, working: true, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    expect(result).toMatchObject({
      totalWorkDays: 3,
      remainingDays: 1,
      remainingRequired: expect.closeTo(2 * DEFAULT_EXPECTED_HOURS - 1),
    });
  });

  test("remainingRequired is the remaining days' hours minus the savings", () => {
    const rows: RowInput[] = [
      { actual: 9, fixedWork: 8, working: true, inProgress: null, past: true },
      { actual: null, fixedWork: null, working: true, inProgress: null, past: false },
    ];
    expect(accumulateRows(rows).remainingRequired).toBeCloseTo(DEFAULT_EXPECTED_HOURS - 1);
  });

  test("inProgressEstimatedDiff is null when no in-progress row", () => {
    const rows: RowInput[] = [
      { actual: 8, fixedWork: 8, working: true, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    expect(result.inProgressEstimatedDiff).toBeNull();
  });

  test("empty rows", () => {
    const result = accumulateRows([]);
    expect(result.totalWorkDays).toBe(0);
    expect(result.cumulativeDiff).toBe(0);
    expect(result.inProgressEstimatedDiff).toBeNull();
  });

  test("error row (working: false) is excluded from all counts", () => {
    const rows: RowInput[] = [
      { actual: 9, fixedWork: 8, working: true, inProgress: null, past: false }, // worked day
      { actual: null, fixedWork: null, working: false, inProgress: null, past: false }, // error row
      { actual: null, fixedWork: null, working: true, inProgress: null, past: false }, // future day
    ];
    const result = accumulateRows(rows);
    expect(result.totalWorkDays).toBe(2); // worked + future (not error)
    expect(result.workedDays).toBe(1);
    expect(result.remainingDays).toBe(1); // only the future day (not error)
  });

  test("actual equals DEFAULT_EXPECTED_HOURS contributes 0 to overtimeDiff", () => {
    const rows: RowInput[] = [
      { actual: 8, fixedWork: 8, working: true, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    expect(result.overtimeDiff).toBe(0);
  });

  test("actual below DEFAULT_EXPECTED_HOURS contributes 0 to overtimeDiff", () => {
    const rows: RowInput[] = [
      { actual: 7, fixedWork: 8, working: true, inProgress: null, past: false },
    ];
    const result = accumulateRows(rows);
    // Math.max(0, 7 - 8) = 0; undertime does not reduce overtimeDiff
    expect(result.overtimeDiff).toBe(0);
  });
});

describe("buildDashboardSummary", () => {
  test("empty data", () => {
    const summary = summarize(makeData([]));
    expect(summary).toMatchObject({
      totalWorkDays: 0,
      workedDays: 0,
      remainingDays: 0,
      totalActual: 0,
      cumulativeDiff: 0,
    });
    expect(summary.dailyRows).toStrictEqual([]);
  });

  test("basic summary computation with worked days", () => {
    const summary = summarize(
      makeData([
        makeDashboardRow({
          date: "03/01（月）",
          actual: 9,
          fixedWork: 8,
          overtime: 1,
          breakTime: 1,
        }),
        makeDashboardRow({
          date: "03/02（火）",
          actual: 7.5,
          fixedWork: 8,
          overtime: 0,
          breakTime: 1,
        }),
      ]),
    );
    expect(summary).toMatchObject({
      totalWorkDays: 2,
      workedDays: 2,
      remainingDays: 0,
      totalActual: expect.closeTo(16.5),
      // summary.cumulativeDiff comes from accumulateRows (DEFAULT_EXPECTED_HOURS-based)
      cumulativeDiff: expect.closeTo(0.5),
      // totalOvertime uses fixedWork as threshold; fixedWork=8 for both days
      // day1: max(0, 9 - 8) = 1, day2: max(0, 7.5 - 8) = 0, total = 1
      totalOvertime: expect.closeTo(1),
      avgWorkTime: expect.closeTo(8.25),
    });
    // Per-row diff uses DEFAULT_EXPECTED_HOURS (8h): Mon actual=9 → diff=1, Tue actual=7.5 → diff=-0.5
    expect(summary.dailyRows).toMatchObject([
      { diff: expect.closeTo(1), cumulativeDiff: expect.closeTo(1) },
      { diff: expect.closeTo(-0.5), cumulativeDiff: expect.closeTo(0.5) },
    ]);
  });

  test("statutoryOvertime overrides day-based totalOvertime when present", () => {
    // フレックスでは日次の 実績−所定 は残業ではないため、
    // 月次集計の基準外労働時間を優先する (issue #44)
    const rows = [makeDashboardRow({ actual: 9, fixedWork: 8 })];
    const summary = summarize({ ...makeData(rows), statutoryOvertime: 5.5 });
    expect(summary.totalOvertime).toBeCloseTo(5.5);
  });

  test("null statutoryOvertime falls back to day-based totalOvertime", () => {
    const rows = [makeDashboardRow({ actual: 9, fixedWork: 8 })];
    const summary = summarize({ ...makeData(rows), statutoryOvertime: null });
    expect(summary.totalOvertime).toBeCloseTo(1);
  });

  test("working: false rows are excluded from work day counts", () => {
    const summary = summarize(
      makeData([
        makeDashboardRow({
          date: "03/01（土）",
          isWeekend: true,
          dayType: "所定休日",
          working: false,
        }),
        makeDashboardRow({
          date: "03/02（日）",
          isWeekend: true,
          dayType: "法定休日",
          working: false,
        }),
      ]),
    );
    expect(summary.totalWorkDays).toBe(0);
    expect(summary.workedDays).toBe(0);
  });

  test("future working days counted as remainingDays", () => {
    const summary = summarize(
      makeData([
        makeDashboardRow({ date: "03/01（月）", actual: 8, fixedWork: 8 }),
        makeDashboardRow({ date: "03/02（火）" }),
        makeDashboardRow({ date: "03/03（水）" }),
      ]),
    );
    expect(summary.totalWorkDays).toBe(3);
    expect(summary.workedDays).toBe(1);
    expect(summary.remainingDays).toBe(2);
  });

  test("a past blank working day is not a remaining day but stays in the required hours", () => {
    const rows = [
      makeDashboardRow({ date: "03/02（月）", actual: 9, fixedWork: 8 }),
      makeDashboardRow({ date: "03/03（火）" }),
      makeDashboardRow({ date: "03/04（水）" }),
    ];
    const jst0304 = new Date("2026-03-04T00:00:00Z");
    const summary = buildDashboardSummary(makeData(rows), jst0304);
    expect(summary).toMatchObject({
      remainingDays: 1,
      remainingRequired: expect.closeTo(2 * DEFAULT_EXPECTED_HOURS - 1),
    });
  });

  test("projectedTotal extrapolates from average of worked days", () => {
    const rows = [];
    for (let i = 0; i < 5; i++) {
      rows.push(makeDashboardRow({ date: `03/0${i + 1}`, actual: 8.5, fixedWork: 8 }));
    }
    for (let i = 0; i < 10; i++) {
      rows.push(makeDashboardRow({ date: `03/${i + 6}` }));
    }
    const summary = summarize(makeData(rows));
    expect(summary.projectedTotal).toBeCloseTo(127.5);
  });

  test("nightOvertime is aggregated into totalNightOvertime", () => {
    const summary = summarize(
      makeData([
        makeDashboardRow({ date: "03/01", actual: 10, fixedWork: 8, nightOvertime: 1.5 }),
        makeDashboardRow({ date: "03/02", actual: 9, fixedWork: 8, nightOvertime: 0.5 }),
      ]),
    );
    expect(summary.totalNightOvertime).toBeCloseTo(2);
  });

  test("projectedTotal = 0 when workedDays = 0", () => {
    const summary = summarize(
      makeData([
        makeDashboardRow({ date: "03/01（月）" }),
        makeDashboardRow({ date: "03/02（火）" }),
      ]),
    );
    expect(summary.workedDays).toBe(0);
    expect(summary.projectedTotal).toBe(0);
    expect(summary.progressPercent).toBe(0);
    expect(summary.avgWorkTime).toBe(0);
  });

  test("leaveBalances are passed through", () => {
    const leaves = [
      { label: "有休", used: 2, remaining: 8 },
      { label: "代休", used: 1, remaining: 0 },
    ];
    const summary = summarize(makeData([], leaves));
    expect(summary.leaveBalances).toStrictEqual(leaves);
  });

  test("per-row diff uses DEFAULT_EXPECTED_HOURS: two Mondays with different actuals", () => {
    const summary = summarize(
      makeData([
        makeDashboardRow({ date: "03/03（月）", actual: 8, fixedWork: 8 }),
        makeDashboardRow({ date: "03/10（月）", actual: 10, fixedWork: 8 }),
      ]),
    );
    // Both rows use DEFAULT_EXPECTED_HOURS (8h) as baseline
    // row1.diff = 8 - 8 = 0, row2.diff = 10 - 8 = 2
    expect(defined(summary.dailyRows[0]).diff).toBeCloseTo(0);
    expect(defined(summary.dailyRows[1]).diff).toBeCloseTo(2);
  });

  test("isPublicHoliday is true when schedule contains 公休", () => {
    const summary = summarize(
      makeData([
        makeDashboardRow({ date: "03/01", schedule: "複数回休憩(公休)", working: false }),
        makeDashboardRow({ date: "03/02", actual: 8, fixedWork: 8 }),
      ]),
    );
    expect(defined(summary.dailyRows[0]).isPublicHoliday).toBe(true);
    expect(defined(summary.dailyRows[1]).isPublicHoliday).toBe(false);
  });

  test("progressPercent is measured against the whole month, not only worked days", () => {
    const totalWorkDays = 20;
    const workedHours = DEFAULT_EXPECTED_HOURS;
    const rows = [makeDashboardRow({ date: "03/01（月）", actual: workedHours, fixedWork: 8 })];
    for (let day = 2; day <= totalWorkDays; day++) {
      rows.push(makeDashboardRow({ date: `03/${day}` }));
    }
    const summary = summarize(makeData(rows));
    // 分母は月全体の所定時間(勤務済み日だけを分母にすると常に100%になってしまう)
    const expected = (workedHours / (totalWorkDays * DEFAULT_EXPECTED_HOURS)) * 100;
    expect(summary.progressPercent).toBeCloseTo(expected);
  });
});
