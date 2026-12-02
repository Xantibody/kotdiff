import { describe, expect, test, vi } from "vite-plus/test";

import { asDecimalHours } from "../value-objects/TimeRecord";
import { detectTimeRecordErrors } from "./TimeRecordErrorDetector";
import type { DayTimeRecords } from "./TimeRecordErrorDetector";

vi.setConfig({ testTimeout: 5000 });

function hours(...values: readonly number[]): ReturnType<typeof asDecimalHours>[] {
  return values.map((v) => asDecimalHours(v));
}

function day(records: Partial<Record<keyof DayTimeRecords, readonly number[]>>): DayTimeRecords {
  return {
    clockIns: hours(...(records.clockIns ?? [])),
    clockOuts: hours(...(records.clockOuts ?? [])),
    breakStarts: hours(...(records.breakStarts ?? [])),
    breakEnds: hours(...(records.breakEnds ?? [])),
  };
}

describe("detectTimeRecordErrors", () => {
  test("a day with no punch at all", () => {
    expect(detectTimeRecordErrors(day({}))).toStrictEqual([{ kind: "no-records", time: null }]);
  });

  test("a clean day has no error", () => {
    expect(
      detectTimeRecordErrors(
        day({ clockIns: [9], clockOuts: [18], breakStarts: [12], breakEnds: [13] }),
      ),
    ).toStrictEqual([]);
  });

  test("several clock-in and clock-out pairs in one day are fine", () => {
    expect(
      detectTimeRecordErrors(
        day({ clockIns: [9, 14], clockOuts: [12, 18], breakStarts: [15], breakEnds: [15.5] }),
      ),
    ).toStrictEqual([]);
  });

  test("a clock-in left open is a missing clock-out at the clock-in", () => {
    expect(detectTimeRecordErrors(day({ clockIns: [9] }))).toStrictEqual([
      { kind: "missing-clock-out", time: 9 },
    ]);
  });

  test("a clock-out with nothing open is a missing clock-in", () => {
    expect(detectTimeRecordErrors(day({ clockOuts: [18] }))).toStrictEqual([
      { kind: "missing-clock-in", time: 18 },
    ]);
  });

  test("a second clock-in before any clock-out is a duplicate", () => {
    expect(detectTimeRecordErrors(day({ clockIns: [9, 10.5], clockOuts: [18] }))).toStrictEqual([
      { kind: "duplicate-clock-in", time: 10.5 },
    ]);
  });

  test("clocking out during a break is a missing break end at the break start", () => {
    expect(
      detectTimeRecordErrors(day({ clockIns: [9], clockOuts: [18], breakStarts: [12] })),
    ).toStrictEqual([{ kind: "missing-break-end", time: 12 }]);
  });

  test("a second break start during a break is a duplicate", () => {
    expect(
      detectTimeRecordErrors(
        day({ clockIns: [9], clockOuts: [18], breakStarts: [12, 15], breakEnds: [16] }),
      ),
    ).toStrictEqual([{ kind: "duplicate-break-start", time: 15 }]);
  });

  test("a break end with no break open is a missing break start", () => {
    expect(
      detectTimeRecordErrors(day({ clockIns: [9], clockOuts: [18], breakEnds: [13] })),
    ).toStrictEqual([{ kind: "missing-break-start", time: 13 }]);
  });

  test("a break taken after clocking out is outside work, its end is not reported again", () => {
    expect(
      detectTimeRecordErrors(
        day({ clockIns: [9], clockOuts: [18], breakStarts: [19], breakEnds: [19.5] }),
      ),
    ).toStrictEqual([{ kind: "break-outside-work", time: 19 }]);
  });

  test("ending the day on a break misses both the break end and the clock-out", () => {
    expect(detectTimeRecordErrors(day({ clockIns: [9], breakStarts: [12] }))).toStrictEqual([
      { kind: "missing-break-end", time: 12 },
      { kind: "missing-clock-out", time: 9 },
    ]);
  });

  test("punches earlier than the first clock-in belong to the next day", () => {
    // 22:00 出勤、23:00〜23:30 休憩、翌 01:40 退勤
    expect(
      detectTimeRecordErrors(
        day({ clockIns: [22], clockOuts: [1 + 40 / 60], breakStarts: [23], breakEnds: [23.5] }),
      ),
    ).toStrictEqual([]);
  });
});
