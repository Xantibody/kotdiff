import { describe, expect, test, vi } from "vite-plus/test";
import { timecardUrlOf } from "./TimecardUrl";

vi.setConfig({ testTimeout: 5000 });

describe("timecardUrlOf", () => {
  test("keeps the session path and asks for this month's timecard", () => {
    expect(
      timecardUrlOf(
        "https://s2.ta.kingoftime.jp/admin/abc123?page_id=/working/monthly_individual_working_list&date_selection_type=1&x=y",
      ),
    ).toBe(
      "https://s2.ta.kingoftime.jp/admin/abc123?page_id=/working/monthly_individual_working_list",
    );
  });

  test("returns null outside the admin pages", () => {
    expect(timecardUrlOf("https://s2.ta.kingoftime.jp/independent/recorder2/personal")).toBeNull();
  });

  test("returns null for a page outside KOT", () => {
    expect(timecardUrlOf("http://127.0.0.1:8080/admin/abc123")).toBeNull();
  });
});
