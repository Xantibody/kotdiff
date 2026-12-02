import { describe, expect, test, vi } from "vite-plus/test";
import { maskTimecardUrl, timecardUrlOf } from "./TimecardUrl";

vi.setConfig({ testTimeout: 5000 });

describe("timecardUrlOf", () => {
  // KOT shows the timecard only with the one-time key it put in the URL (a random name
  // and value), so none of the query is dropped
  test("keeps the whole URL of the timecard page", () => {
    const href =
      "https://s2.ta.kingoftime.jp/admin/abc123?page_id=/working/monthly_individual_working_list&call_from=individual_view&date_selection_type=1&aBcDeFgH=1a2b3c";
    expect(timecardUrlOf(href)).toBe(href);
  });

  test("drops the fragment", () => {
    expect(
      timecardUrlOf(
        "https://s2.ta.kingoftime.jp/admin/abc123?page_id=/working/monthly_individual_working_list#top",
      ),
    ).toBe(
      "https://s2.ta.kingoftime.jp/admin/abc123?page_id=/working/monthly_individual_working_list",
    );
  });

  test("returns null for another admin page, whose URL does not open the timecard", () => {
    expect(timecardUrlOf("https://s2.ta.kingoftime.jp/admin/abc123?page_id=/top")).toBeNull();
  });

  test("returns null for an admin page reached by a form, with no query", () => {
    expect(timecardUrlOf("https://s2.ta.kingoftime.jp/admin/abc123")).toBeNull();
  });

  test("returns null outside the admin pages", () => {
    expect(timecardUrlOf("https://s2.ta.kingoftime.jp/independent/recorder2/personal")).toBeNull();
  });

  test("returns null for a page outside KOT", () => {
    expect(
      timecardUrlOf(
        "http://127.0.0.1:8080/admin/abc123?page_id=/working/monthly_individual_working_list",
      ),
    ).toBeNull();
  });
});

describe("maskTimecardUrl", () => {
  test("keeps only both ends of the session token", () => {
    expect(
      maskTimecardUrl(
        "https://s2.ta.kingoftime.jp/admin/abcdefghijklmnop?page_id=/working/monthly_individual_working_list",
      ),
    ).toBe(
      "https://s2.ta.kingoftime.jp/admin/abcd…mnop?page_id=/working/monthly_individual_working_list",
    );
  });

  test("hides a short token entirely", () => {
    expect(maskTimecardUrl("https://s2.ta.kingoftime.jp/admin/abc")).toBe(
      "https://s2.ta.kingoftime.jp/admin/…",
    );
  });

  test("leaves a URL without a token as it is", () => {
    expect(maskTimecardUrl("https://example.com/")).toBe("https://example.com/");
  });
});
