import { describe, expect, test, vi } from "vite-plus/test";
import { isDateTextBeforeJstDay } from "./WorkDayDate";

vi.setConfig({ testTimeout: 5000 });

describe("isDateTextBeforeJstDay", () => {
  // KOT dates are JST, so each instant is written in UTC to keep the tests timezone-free
  const jst0707_0100 = new Date("2026-07-06T16:00:00Z"); // JST 2026-07-07 01:00

  test("today is not before today", () => {
    expect(isDateTextBeforeJstDay("07/07（火）", jst0707_0100)).toBe(false);
  });

  test("yesterday is before today", () => {
    expect(isDateTextBeforeJstDay("07/06（月）", jst0707_0100)).toBe(true);
  });

  test("tomorrow is not before today", () => {
    expect(isDateTextBeforeJstDay("07/08（水）", jst0707_0100)).toBe(false);
  });

  test("a day of the previous month is before today", () => {
    expect(isDateTextBeforeJstDay("06/30（火）", jst0707_0100)).toBe(true);
  });

  test("a day of the next month is not before today", () => {
    expect(isDateTextBeforeJstDay("08/01（土）", jst0707_0100)).toBe(false);
  });

  test("december is before january across the year boundary", () => {
    const jst0101 = new Date("2026-12-31T15:30:00Z"); // JST 2027-01-01 00:30
    expect(isDateTextBeforeJstDay("12/31（木）", jst0101)).toBe(true);
  });

  test("january is not before december across the year boundary", () => {
    const jst1231 = new Date("2026-12-31T05:00:00Z"); // JST 2026-12-31 14:00
    expect(isDateTextBeforeJstDay("01/01（金）", jst1231)).toBe(false);
  });

  test("text without a date is not before today", () => {
    expect(isDateTextBeforeJstDay("", jst0707_0100)).toBe(false);
  });
});
