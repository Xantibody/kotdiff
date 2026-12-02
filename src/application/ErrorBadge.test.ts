import { describe, expect, test, vi } from "vite-plus/test";
import { errorBadge } from "./ErrorBadge";

vi.setConfig({ testTimeout: 5000 });

describe("errorBadge", () => {
  test("shows nothing when the timecard has no error days", () => {
    expect(errorBadge({ kind: "checked", errorWork: [] }).text).toBe("");
  });

  test("shows the number of error days in red", () => {
    expect(errorBadge({ kind: "checked", errorWork: ["a", "b", "c"] })).toStrictEqual({
      text: "3",
      color: "#d32f2f",
      title: "KotDiff: エラー勤務 3日",
    });
  });

  test("shows a grey question mark when the KOT login has expired", () => {
    expect(errorBadge({ kind: "loggedOut" })).toStrictEqual({
      text: "?",
      color: "#9e9e9e",
      title: "KotDiff: KOT にログインすると確認を再開します",
    });
  });
});
