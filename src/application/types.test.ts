import { describe, expect, test, vi } from "vite-plus/test";
import { isCheckTimecardFailure } from "./types";

vi.setConfig({ testTimeout: 5000 });

describe("isCheckTimecardFailure", () => {
  test("accepts the offscreen document's failure with its reason", () => {
    expect(
      isCheckTimecardFailure({ type: "kotdiff-check-timecard-failed", reason: "Failed to fetch" }),
    ).toBe(true);
  });

  test("rejects a failure without a reason", () => {
    expect(isCheckTimecardFailure({ type: "kotdiff-check-timecard-failed" })).toBe(false);
  });

  test("rejects a timecard check", () => {
    expect(isCheckTimecardFailure({ kind: "checked", errorWork: [] })).toBe(false);
  });
});
