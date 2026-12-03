import { describe, expect, test, vi } from "vite-plus/test";
import { buildPopupBannerData } from "./PopupInfo";
import type { DashboardData, DashboardRow } from "../types";

vi.setConfig({ testTimeout: 5000 });

function makeRow(overrides: Partial<DashboardRow> = {}): DashboardRow {
  return {
    date: "07/01（水）",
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
  overrides: Readonly<Partial<DashboardData>> = {},
): DashboardData {
  return { rows, leaveBalances: [], generatedAt: "2026-07-02T00:00:00.000Z", ...overrides };
}

// 2026-07-02 15:00 JST
const NOW = new Date("2026-07-02T06:00:00.000Z");

describe("buildPopupBannerData", () => {
  test("a month without rows has no days left, no savings and no clock-out target", () => {
    expect(buildPopupBannerData(makeData([]), NOW)).toMatchObject({
      remainingDays: 0,
      cumulativeDiff: 0,
      clockOutTarget: null,
    });
  });

  test("today's open shift gives the clock-out target as of now", () => {
    const data = makeData([
      makeRow({ date: "07/01（水）", actual: 9, startTime: "9:00", endTime: "19:00" }),
      makeRow({
        date: "07/02（木）",
        startTime: "9:00",
        breakStarts: ["12:00"],
        breakEnds: ["13:00"],
      }),
    ]);
    // 9:00 to 15:00 less the 1h break is 5h. With +1h saved, 8 - 1 - 5 = 2h are left
    expect(buildPopupBannerData(data, NOW).clockOutTarget).toStrictEqual({
      remainingHours: 2,
      targetLabel: "17:00",
    });
  });

  test("yesterday's shift is still open after midnight when it has the last clock-in", () => {
    // 2026-07-03 01:00 JST, five hours after a 20:00 clock-in
    const afterMidnight = new Date("2026-07-02T16:00:00.000Z");
    const data = makeData([makeRow({ date: "07/02（木）", startTime: "20:00" })]);
    expect(buildPopupBannerData(data, afterMidnight).clockOutTarget).toStrictEqual({
      remainingHours: 3,
      targetLabel: "4:00",
    });
  });

  test("a past day's forgotten clock-out is not an open shift (issue #46)", () => {
    const data = makeData([makeRow({ date: "06/30（火）", startTime: "9:00" })]);
    expect(buildPopupBannerData(data, NOW).clockOutTarget).toBeNull();
  });

  test("yesterday's open row is a forgotten clock-out when a later row has a clock-in", () => {
    const data = makeData([
      makeRow({ date: "07/01（水）", startTime: "9:00" }),
      makeRow({ date: "07/02（木）", actual: 9, startTime: "9:00", endTime: "19:00" }),
    ]);
    expect(buildPopupBannerData(data, NOW).clockOutTarget).toBeNull();
  });

  test("yesterday's open row is a forgotten clock-out once it is longer than a shift", () => {
    const data = makeData([makeRow({ date: "07/01（水）", startTime: "9:00" })]);
    expect(buildPopupBannerData(data, NOW).clockOutTarget).toBeNull();
  });

  test("on a break, the work up to the break start counts", () => {
    const data = makeData([
      makeRow({ date: "07/02（木）", startTime: "9:00", breakStarts: ["14:00"] }),
    ]);
    // 9:00 to 14:00 is 5h; the 3h left run from 15:00 to 18:00
    expect(buildPopupBannerData(data, NOW).clockOutTarget).toStrictEqual({
      remainingHours: 3,
      targetLabel: "18:00",
    });
  });

  test("the saved statutory overtime is the overtime, as on the page (issue #44)", () => {
    const data = makeData([makeRow({ actual: 10, fixedWork: 8 })], { statutoryOvertime: 5 });
    expect(buildPopupBannerData(data, NOW).currentOvertime).toBe(5);
  });
});
