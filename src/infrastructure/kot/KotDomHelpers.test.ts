import { describe, expect, test, vi } from "vite-plus/test";

import { defined } from "../../test-utils";
import {
  getCell,
  getCellValue,
  isWorkingDay,
  detectInProgressRow,
  detectSameDayInProgressRow,
  detectCrossMidnightInProgressRow,
  findLastClockInRow,
  addColumnTooltips,
  readDayTimeRecords,
} from "./KotDomHelpers";

vi.setConfig({ testTimeout: 5000 });

// detect 系関数は null を返すため、undefined 用の defined と同じ要領で null を除外する
function nonNull<T>(x: T | null): T {
  if (x === null) {
    throw new Error("expected non-null value");
  }
  return x;
}

function makeCellValueRow(sortIndex: string, text: string): Element {
  const row = document.createElement("tr");
  const td = document.createElement("td");
  td.dataset.htSortIndex = sortIndex;
  const p = document.createElement("p");
  p.textContent = text;
  td.append(p);
  row.append(td);
  return row;
}

function makeWorkingDayRow(
  scheduleText: string,
  dayClass?: "saturday" | "sunday",
  hasDayCell = true,
): Element {
  const row = document.createElement("tr");
  const td = document.createElement("td");
  td.dataset.htSortIndex = "SCHEDULE";
  td.textContent = scheduleText;
  row.append(td);
  if (hasDayCell) {
    const dayTd = document.createElement("td");
    dayTd.dataset.htSortIndex = "WORK_DAY";
    if (dayClass === "saturday") {
      dayTd.classList.add("htBlock-scrollTable_saturday");
    } else if (dayClass === "sunday") {
      dayTd.classList.add("htBlock-scrollTable_sunday");
    }
    row.append(dayTd);
  }
  return row;
}

function appendCell(row: Element, sortIndex: string, text: string): void {
  const td = document.createElement("td");
  td.dataset.htSortIndex = sortIndex;
  td.textContent = text;
  row.append(td);
}

function makeInProgressRow(opts: {
  readonly start?: string;
  readonly end?: string;
  readonly allWork?: string;
  readonly restStarts?: string;
  readonly restEnds?: string;
}): Element {
  const row = document.createElement("tr");
  if (opts.start !== undefined) {
    appendCell(row, "START_TIMERECORD", opts.start);
  }
  if (opts.end !== undefined) {
    appendCell(row, "END_TIMERECORD", opts.end);
  }
  if (opts.allWork !== undefined) {
    appendCell(row, "ALL_WORK_MINUTE", opts.allWork);
  }
  if (opts.restStarts !== undefined) {
    appendCell(row, "REST_START_TIMERECORD", opts.restStarts);
  }
  if (opts.restEnds !== undefined) {
    appendCell(row, "REST_END_TIMERECORD", opts.restEnds);
  }
  return row;
}

describe("getCell", () => {
  test("returns cell by sort index", () => {
    const row = document.createElement("tr");
    const td = document.createElement("td");
    td.dataset.htSortIndex = "ALL_WORK_MINUTE";
    row.append(td);
    expect(getCell(row, "ALL_WORK_MINUTE")).toBe(td);
  });

  test("returns null when not found", () => {
    const row = document.createElement("tr");
    expect(getCell(row, "ALL_WORK_MINUTE")).toBeNull();
  });
});

describe("getCellValue", () => {
  test("returns numeric value from cell's <p> element", () => {
    const row = makeCellValueRow("ALL_WORK_MINUTE", "8.30");
    expect(getCellValue(row, "ALL_WORK_MINUTE")).toBe(8.5);
  });

  test("returns null for empty text", () => {
    const row = makeCellValueRow("ALL_WORK_MINUTE", "");
    expect(getCellValue(row, "ALL_WORK_MINUTE")).toBeNull();
  });

  test("returns null when cell not found", () => {
    const row = document.createElement("tr");
    expect(getCellValue(row, "ALL_WORK_MINUTE")).toBeNull();
  });
});

describe("isWorkingDay", () => {
  test("returns true for weekday with empty schedule", () => {
    expect(isWorkingDay(makeWorkingDayRow(""))).toBe(true);
  });

  test("returns false for saturday with empty schedule", () => {
    expect(isWorkingDay(makeWorkingDayRow("", "saturday"))).toBe(false);
  });

  test("returns false for sunday with empty schedule", () => {
    expect(isWorkingDay(makeWorkingDayRow("", "sunday"))).toBe(false);
  });

  test("returns false for public holiday", () => {
    expect(isWorkingDay(makeWorkingDayRow("複数回休憩(公休)"))).toBe(false);
  });

  test("returns true for non-holiday schedule", () => {
    expect(isWorkingDay(makeWorkingDayRow("複数回休憩"))).toBe(true);
  });

  test("returns false for full-day leave (有休) without recorded work", () => {
    expect(isWorkingDay(makeWorkingDayRow("複数回休憩(有休)"))).toBe(false);
  });

  test("returns false for company-defined leave (夏季休暇) without recorded work", () => {
    expect(isWorkingDay(makeWorkingDayRow("複数回休憩(夏季休暇)"))).toBe(false);
  });

  test("returns true for half-day leave with recorded work", () => {
    const row = makeWorkingDayRow("複数回休憩(PM有休)");
    const td = document.createElement("td");
    td.dataset.htSortIndex = "ALL_WORK_MINUTE";
    const p = document.createElement("p");
    p.textContent = "4.00";
    td.append(p);
    row.append(td);
    expect(isWorkingDay(row)).toBe(true);
  });

  test("returns false when WORK_DAY_TYPE is 法定外休日 even without leave keyword", () => {
    const row = makeWorkingDayRow("複数回休憩");
    appendCell(row, "WORK_DAY_TYPE", "法定外休日");
    expect(isWorkingDay(row)).toBe(false);
  });

  test("returns false when WORK_DAY cell is missing and schedule is empty", () => {
    expect(isWorkingDay(makeWorkingDayRow("", undefined, false))).toBe(false);
  });

  test("returns false for row with specific-uncomplete class", () => {
    const row = document.createElement("tr");
    const scheduleTd = document.createElement("td");
    scheduleTd.dataset.htSortIndex = "SCHEDULE";
    scheduleTd.textContent = "";
    row.append(scheduleTd);
    const errorTd = document.createElement("td");
    errorTd.classList.add("specific-uncomplete");
    row.append(errorTd);
    expect(isWorkingDay(row)).toBe(false);
  });
});

function makeTable(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): HTMLTableElement {
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const h of headers) {
    const th = document.createElement("th");
    th.textContent = h;
    headerRow.append(th);
  }
  thead.append(headerRow);
  table.append(thead);

  const tbody = document.createElement("tbody");
  for (const cells of rows) {
    const tr = document.createElement("tr");
    for (const text of cells) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(tbody);
  return table;
}

describe("addColumnTooltips", () => {
  test("sets data-kotdiff-tooltip on each td matching header name", () => {
    const table = makeTable(["日付", "勤務時間"], [["03/04", "8:00"]]);
    addColumnTooltips(table);
    const tds = table.querySelectorAll<HTMLTableCellElement>("tbody tr td");
    expect(defined(tds[0]).dataset.kotdiffTooltip).toBe("日付");
    expect(defined(tds[1]).dataset.kotdiffTooltip).toBe("勤務時間");
  });

  test("does nothing when thead or tbody is missing", () => {
    const table = document.createElement("table");
    expect(() => addColumnTooltips(table)).not.toThrow();
  });

  test("skips empty header names", () => {
    const table = makeTable(["日付", ""], [["03/04", "8:00"]]);
    addColumnTooltips(table);
    const tds = table.querySelectorAll<HTMLTableCellElement>("tbody tr td");
    expect(defined(tds[0]).dataset.kotdiffTooltip).toBe("日付");
    expect(defined(tds[1]).dataset.kotdiffTooltip).toBeUndefined();
  });
});

function makeUncompleteRow(dateText: string): Element {
  const row = makeInProgressRow({
    start: "A\n10:13\n",
    end: "",
    allWork: "",
    restStarts: "A\n11:48\nA\n20:13\n",
    restEnds: "A\n12:41\nA\n23:24\n",
  });
  const dateTd = document.createElement("td");
  dateTd.dataset.htSortIndex = "WORK_DAY";
  dateTd.classList.add("specific-uncomplete");
  dateTd.textContent = dateText;
  row.append(dateTd);
  return row;
}

describe("detectCrossMidnightInProgressRow", () => {
  // KOT の日付は JST 基準のため、テストは JST の瞬間を UTC 文字列で表しタイムゾーン非依存にする
  const jst0703_0008 = new Date("2026-07-02T15:08:00Z"); // JST 2026-07-03 00:08

  test("returns InProgressRowData for uncomplete row dated yesterday", () => {
    const row = makeUncompleteRow("07/02（木）");
    const result = detectCrossMidnightInProgressRow(row, jst0703_0008);
    expect(result).not.toBeNull();
    expect(nonNull(result).startTime).toBeCloseTo(10 + 13 / 60, 5);
    expect(nonNull(result).isOnBreak).toBe(false);
  });

  test("returns null when row is dated before yesterday (stale error row)", () => {
    const row = makeUncompleteRow("07/01（水）");
    expect(detectCrossMidnightInProgressRow(row, jst0703_0008)).toBeNull();
  });

  test("returns null when row is not marked uncomplete", () => {
    const row = makeUncompleteRow("07/02（木）");
    row.querySelector(".specific-uncomplete")?.classList.remove("specific-uncomplete");
    expect(detectCrossMidnightInProgressRow(row, jst0703_0008)).toBeNull();
  });

  test("returns null when row has end punch (completed but errored)", () => {
    const row = makeUncompleteRow("07/02（木）");
    const endCell = defined(row.querySelector('td[data-ht-sort-index="END_TIMERECORD"]'));
    endCell.textContent = "A\n23:50\n";
    expect(detectCrossMidnightInProgressRow(row, jst0703_0008)).toBeNull();
  });

  // The day after a forgotten clock-out shows the same open row as a night shift.
  // A shift longer than 16 hours is treated as the forgotten clock-out
  test("returns null when yesterday's clock-in is more than 16 hours ago", () => {
    const row = makeUncompleteRow("07/02（木）");
    const jst0703_0900 = new Date("2026-07-03T00:00:00Z");
    expect(detectCrossMidnightInProgressRow(row, jst0703_0900)).toBeNull();
  });

  test("keeps the row in progress up to 16 hours after clock-in", () => {
    const row = makeUncompleteRow("07/02（木）");
    const jst0703_0213 = new Date("2026-07-02T17:13:00Z");
    expect(detectCrossMidnightInProgressRow(row, jst0703_0213)).not.toBeNull();
  });

  test("detects across year boundary (12/31 row on 01/01)", () => {
    const row = makeUncompleteRow("12/31（木）");
    const now = new Date("2026-12-31T15:30:00Z"); // JST 2027-01-01 00:30
    expect(detectCrossMidnightInProgressRow(row, now)).not.toBeNull();
  });
});

function makeDatedInProgressRow(dateText: string): Element {
  const row = makeInProgressRow({
    start: "A\n09:00\n",
    end: "",
    allWork: "",
    restStarts: "",
    restEnds: "",
  });
  const dateTd = document.createElement("td");
  dateTd.dataset.htSortIndex = "WORK_DAY";
  dateTd.textContent = dateText;
  row.append(dateTd);
  return row;
}

describe("detectSameDayInProgressRow", () => {
  // KOT の日付は JST 基準のため、テストは JST の瞬間を UTC 文字列で表しタイムゾーン非依存にする
  const jst0707_1400 = new Date("2026-07-07T05:00:00Z"); // JST 2026-07-07 14:00

  test("returns InProgressRowData for in-progress row dated today", () => {
    const row = makeDatedInProgressRow("07/07（火）");
    const result = detectSameDayInProgressRow(row, jst0707_1400);
    expect(result).not.toBeNull();
    expect(nonNull(result).startTime).toBe(9);
  });

  test("returns null for in-progress row dated in the past (forgotten clock-out)", () => {
    const row = makeDatedInProgressRow("07/02（木）");
    expect(detectSameDayInProgressRow(row, jst0707_1400)).toBeNull();
  });

  test("returns null when WORK_DAY cell is missing", () => {
    const row = makeInProgressRow({ start: "A\n09:00\n", end: "", allWork: "" });
    expect(detectSameDayInProgressRow(row, jst0707_1400)).toBeNull();
  });

  test("returns null for completed row dated today", () => {
    const row = makeDatedInProgressRow("07/07（火）");
    const endCell = defined(row.querySelector('td[data-ht-sort-index="END_TIMERECORD"]'));
    endCell.textContent = "A\n18:00\n";
    expect(detectSameDayInProgressRow(row, jst0707_1400)).toBeNull();
  });
});

describe("findLastClockInRow", () => {
  test("returns null when no row has a clock-in", () => {
    const rows = [
      makeInProgressRow({ start: "", end: "" }),
      makeInProgressRow({ start: "", end: "" }),
    ];
    expect(findLastClockInRow(rows)).toBeNull();
  });

  test("returns the only row with a clock-in", () => {
    const clockedIn = makeInProgressRow({ start: "A\n10:13\n", end: "" });
    const rows = [clockedIn, makeInProgressRow({ start: "", end: "" })];
    expect(findLastClockInRow(rows)).toBe(clockedIn);
  });

  test("returns the last of multiple clock-in rows", () => {
    const yesterday = makeInProgressRow({ start: "A\n10:13\n", end: "" });
    const today = makeInProgressRow({ start: "A\n09:00\n", end: "" });
    expect(findLastClockInRow([yesterday, today])).toBe(today);
  });
});

describe("detectInProgressRow", () => {
  test("returns null for completed row (has end time)", () => {
    const row = makeInProgressRow({ start: "09:00", end: "18:00", allWork: "8.00" });
    expect(detectInProgressRow(row)).toBeNull();
  });

  test("returns null for row with no start time", () => {
    const row = makeInProgressRow({ start: "", end: "", allWork: "" });
    expect(detectInProgressRow(row)).toBeNull();
  });

  test("returns InProgressRowData for in-progress row (no breaks)", () => {
    const row = makeInProgressRow({
      start: "09:00",
      end: "",
      allWork: "",
      restStarts: "",
      restEnds: "",
    });
    const result = detectInProgressRow(row);
    expect(result).not.toBeNull();
    expect(nonNull(result).startTime).toBe(9);
    expect(nonNull(result).restStarts).toStrictEqual([]);
    expect(nonNull(result).restEnds).toStrictEqual([]);
    expect(nonNull(result).isOnBreak).toBe(false);
  });

  test("returns InProgressRowData for row currently on break", () => {
    const row = makeInProgressRow({
      start: "09:00",
      end: "",
      allWork: "",
      restStarts: "A\n12:00\n",
      restEnds: "",
    });
    const result = detectInProgressRow(row);
    expect(result).not.toBeNull();
    expect(nonNull(result).isOnBreak).toBe(true);
  });
});

describe("readDayTimeRecords", () => {
  test("reads every punch of each kind, in the order shown", () => {
    const row = makeInProgressRow({
      start: "A\n09:00\nA\n14:00\n",
      end: "A\n12:00\nA\n18:30\n",
      allWork: "",
      restStarts: "A\n15:00\n",
      restEnds: "A\n15:15\n",
    });
    expect(readDayTimeRecords(row)).toStrictEqual({
      clockIns: [9, 14],
      clockOuts: [12, 18.5],
      breakStarts: [15],
      breakEnds: [15.25],
    });
  });

  test("a missing cell reads as no punch", () => {
    const row = makeInProgressRow({ start: "A\n09:00\n" });
    expect(readDayTimeRecords(row)).toStrictEqual({
      clockIns: [9],
      clockOuts: [],
      breakStarts: [],
      breakEnds: [],
    });
  });
});
