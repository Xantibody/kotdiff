import { describe, expect, test, vi } from "vite-plus/test";
import { isTimecardCheck } from "./TimecardCheck";

vi.setConfig({ testTimeout: 5000 });

describe("isTimecardCheck", () => {
  test("accepts a checked result with its error days", () => {
    expect(isTimecardCheck({ kind: "checked", errorDays: 2 })).toBe(true);
  });

  test("accepts a logged-out result", () => {
    expect(isTimecardCheck({ kind: "loggedOut" })).toBe(true);
  });

  test("rejects a checked result without error days", () => {
    expect(isTimecardCheck({ kind: "checked" })).toBe(false);
  });

  test("rejects values that are not results", () => {
    expect([undefined, null, "checked", { kind: "other" }].some(isTimecardCheck)).toBe(false);
  });
});
