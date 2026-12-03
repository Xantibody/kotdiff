import { describe, expect, test, vi } from "vite-plus/test";
import { checkTimecardPage, readTimecardErrors } from "./TimecardErrors";

vi.setConfig({ testTimeout: 5000 });

interface RowSpec {
  readonly date: string;
  readonly start: string;
  readonly end: string;
  readonly error: boolean;
}

function rowHtml({ date, start, end, error }: RowSpec): string {
  const cls = error ? ' class="specific-uncomplete"' : "";
  const cell = (index: string, text: string): string =>
    `<td data-ht-sort-index="${index}"${cls}><p>${text}</p></td>`;
  return `<tr>${cell("WORK_DAY", date)}${cell("START_TIMERECORD", start)}${cell(
    "END_TIMERECORD",
    end,
  )}${cell("REST_START_TIMERECORD", "")}${cell("REST_END_TIMERECORD", "")}${cell(
    "ALL_WORK_MINUTE",
    "",
  )}</tr>`;
}

function timecard(rows: readonly RowSpec[]): Document {
  const html = `<div class="htBlock-adjastableTableF_inner"><table><thead><tr></tr></thead><tbody>${rows
    .map(rowHtml)
    .join("")}</tbody></table></div>`;
  return new DOMParser().parseFromString(html, "text/html");
}

// JST 2026-07-07 14:00
const NOW = new Date("2026-07-07T05:00:00Z");
const KOT_URL = "https://s2.ta.kingoftime.jp/admin/abcdefghijklmnop";

describe("checkTimecardPage", () => {
  test("counts the error days of a fetched timecard", () => {
    const page = timecard([
      { date: "07/01（水）", start: "09:00", end: "", error: true },
      { date: "07/02（木）", start: "", end: "18:00", error: true },
    ]);
    expect(
      checkTimecardPage({ html: page.documentElement.outerHTML, url: KOT_URL }, NOW),
    ).toStrictEqual({
      kind: "checked",
      errorWork: [
        "07/01（水） 09:00 出勤の退勤打刻がない",
        "07/02（木） 18:00 退勤の前に出勤打刻がない",
      ],
    });
  });

  test("reads this month's timecard into the dashboard data too", () => {
    const page = timecard([
      { date: "07/06（月）", start: "09:00", end: "18:00", error: false },
      { date: "07/07（火）", start: "09:00", end: "", error: false },
    ]);
    expect(
      checkTimecardPage({ html: page.documentElement.outerHTML, url: KOT_URL }, NOW),
    ).toMatchObject({
      kind: "checked",
      dashboard: {
        rows: [{ date: "07/06（月）" }, { date: "07/07（火）" }],
        generatedAt: NOW.toISOString(),
      },
    });
  });

  test("reports the login page as logged out, with its title and masked URL", () => {
    expect(
      checkTimecardPage(
        { html: "<title>ログイン</title><form id=login></form>", url: KOT_URL },
        NOW,
      ),
    ).toStrictEqual({
      kind: "loggedOut",
      page: { title: "ログイン", url: "https://s2.ta.kingoftime.jp/admin/abcd…mnop" },
    });
  });
});

describe("readTimecardErrors", () => {
  test("returns null for a page without the timecard (the login page)", () => {
    const page = new DOMParser().parseFromString("<form id=login></form>", "text/html");
    expect(readTimecardErrors(page, NOW)).toBeNull();
  });

  test("returns no errors for a timecard without error rows", () => {
    const page = timecard([{ date: "07/06（月）", start: "09:00", end: "18:00", error: false }]);
    expect(readTimecardErrors(page, NOW)).toStrictEqual([]);
  });

  test("returns each error row with its date", () => {
    const page = timecard([
      { date: "07/01（水）", start: "09:00", end: "", error: true },
      { date: "07/06（月）", start: "09:00", end: "18:00", error: false },
    ]);
    expect(readTimecardErrors(page, NOW)?.map((day) => day.date)).toStrictEqual(["07/01（水）"]);
  });

  test("leaves out last night's shift that is still going on", () => {
    // JST 2026-07-07 01:00, eight hours after a 17:00 clock-in on 07/06
    const night = new Date("2026-07-06T16:00:00Z");
    const page = timecard([{ date: "07/06（月）", start: "17:00", end: "", error: true }]);
    expect(readTimecardErrors(page, night)).toStrictEqual([]);
  });
});
