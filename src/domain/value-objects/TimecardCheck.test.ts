import { describe, expect, test, vi } from "vite-plus/test";
import { isTimecardCheck } from "./TimecardCheck";

vi.setConfig({ testTimeout: 5000 });

describe("isTimecardCheck", () => {
  test("accepts a checked result with its error days", () => {
    expect(isTimecardCheck({ kind: "checked", errorWork: ["07/01（水） 打刻がない"] })).toBe(true);
  });

  test("rejects a checked result whose error days are not text", () => {
    expect(isTimecardCheck({ kind: "checked", errorWork: [1] })).toBe(false);
  });

  test("accepts a checked result with the month for the dashboard", () => {
    const dashboard = { rows: [], leaveBalances: [], generatedAt: "2026-07-07T05:00:00.000Z" };
    expect(isTimecardCheck({ kind: "checked", errorWork: [], dashboard })).toBe(true);
  });

  test("rejects a checked result whose dashboard is not the month's data", () => {
    expect(isTimecardCheck({ kind: "checked", errorWork: [], dashboard: { rows: [] } })).toBe(
      false,
    );
  });

  test("accepts a logged-out result", () => {
    expect(isTimecardCheck({ kind: "loggedOut" })).toBe(true);
  });

  test("accepts a logged-out result with the page it got", () => {
    expect(isTimecardCheck({ kind: "loggedOut", page: { title: "t", url: "u" } })).toBe(true);
  });

  test("rejects a logged-out result whose page is not a title and a URL", () => {
    expect(isTimecardCheck({ kind: "loggedOut", page: { title: 1, url: "u" } })).toBe(false);
  });

  test("rejects a checked result without error days", () => {
    expect(isTimecardCheck({ kind: "checked" })).toBe(false);
  });

  test("rejects values that are not results", () => {
    expect([undefined, null, "checked", { kind: "other" }].some(isTimecardCheck)).toBe(false);
  });
});
