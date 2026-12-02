import type { StoragePort } from "../infrastructure/chrome/ports/StoragePort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import { accumulateRows } from "../domain/aggregates/WorkMonth";
import type { AccumulateResult, RowInput } from "../domain/aggregates/WorkMonth";
import {
  buildBannerLines,
  buildErrorWorkNotice,
  buildMissingColumnsLine,
  describeErrorWorkDay,
} from "./BannerInfo";
import type { BannerData, ErrorWorkDay } from "./BannerInfo";
import type { PageLogMessage } from "./types";
import { isThisMonthTimecard, missingColumns } from "./TimecardTable";
import {
  collectErrorWork,
  crossMidnightDataOf,
  findCrossMidnightRow,
  TIMECARD_TABLE_SELECTOR,
} from "./TimecardErrors";
import { maskTimecardUrl, timecardUrlOf } from "../infrastructure/kot/TimecardUrl";
import {
  getCellValue,
  isWorkingDay,
  getCellText,
  detectSameDayInProgressRow,
  getCell,
  addColumnTooltips,
} from "../infrastructure/kot/KotDomHelpers";
import { calcEstimatedWorkTime, calcClockOutTarget } from "../domain/value-objects/InProgressWork";
import type { InProgressRowData } from "../domain/value-objects/InProgressWork";
import { nowAsDecimalHours } from "../domain/value-objects/TimeRecord";
import { isDateTextBeforeJstDay } from "../domain/value-objects/WorkDayDate";
import { formatClockOutTime } from "../domain/value-objects/WorkDuration";
import { DEFAULT_EXPECTED_HOURS } from "../domain/constants";
import { KOTDIFF_MARKER_CLASS } from "../infrastructure/ui/styles";
import {
  createDiffHeader,
  createDiffCell,
  createInProgressDiffCell,
  createEmptyDiffCell,
  highlightBreakCellIfInsufficient,
  updateEstimatedWorkCell,
} from "../infrastructure/ui/DiffColumnRenderer";
import {
  createBannerElement,
  renderBannerLine,
  renderErrorWorkNotice,
  injectStyles,
} from "../infrastructure/ui/BannerRenderer";
import { createPeriodicUpdateController } from "../infrastructure/ui/PeriodicUpdateController";
import type { TimerPort } from "../infrastructure/ui/ports/TimerPort";
import { browserTimerAdapter } from "../infrastructure/ui/BrowserTimerAdapter";
import type { DomReadyPort } from "../infrastructure/ui/ports/DomReadyPort";
import { browserDomAdapter } from "../infrastructure/ui/BrowserDomAdapter";
import { injectDashboardButton } from "../infrastructure/ui/DashboardButtonRenderer";
import { parseKotTable } from "../infrastructure/kot/KotTableParser";
import { rawRowsToWorkDays } from "../infrastructure/kot/WorkDayMapper";
import { scrapeLeaveBalances } from "../infrastructure/kot/LeaveBalanceScraper";
import { scrapeStatutoryOvertime } from "../infrastructure/kot/StatutoryOvertimeScraper";
import { toStorageData } from "./DashboardMapper";

export interface ContentScriptServiceInstance {
  run: () => void;
}

interface InProgressCellResult {
  readonly td: HTMLTableCellElement;
  readonly inProgress: NonNullable<RowInput["inProgress"]>;
  readonly clockOutTarget: NonNullable<BannerData["clockOutTarget"]>;
}

// 月次集計からバナー表示用の値を組み立てる
function buildBannerData(
  acc: AccumulateResult,
  statutoryOvertime: number | null,
  clockOutTarget: Exclude<BannerData["clockOutTarget"], undefined>,
): BannerData {
  const { remainingRequired } = acc;
  const avgPerDay = acc.remainingDays > 0 ? remainingRequired / acc.remainingDays : 0;
  return {
    remainingDays: acc.remainingDays,
    remainingRequired,
    avgPerDay,
    cumulativeDiff: acc.cumulativeDiff,
    // フレックスでは日次の 実績−所定 は残業ではないため、月次集計の
    // 基準外労働時間があれば残業警告もそちらを使う (issue #44)
    currentOvertime: statutoryOvertime ?? acc.overtimeDiff,
    clockOutTarget,
  };
}

function renderErrorWork(banner: HTMLElement, errorWork: readonly ErrorWorkDay[]): void {
  const notice = buildErrorWorkNotice(errorWork);
  if (notice) {
    renderErrorWorkNotice(notice, banner);
  }
}

// Writes a line to the debug page's log, for a timecard this page read but did not report
function sendPageLog(
  messaging: MessagingPort,
  level: PageLogMessage["level"],
  message: string,
): void {
  const msg: PageLogMessage = { type: "kotdiff-page-log", level, message };
  messaging.sendMessage(msg).catch(console.error);
}

// Tells the background the error days for the toolbar badge, and the URL it can fetch the
// timecard from later. Only this month's timecard counts, so another month's page is not reported
function reportTimecard(
  messaging: MessagingPort,
  rows: Iterable<Element>,
  thisMonth: boolean,
  errorWork: readonly string[],
): void {
  if (!thisMonth) {
    const dates = [...rows]
      .map((row) => getCellText(row, "WORK_DAY"))
      .filter((text) => text !== "");
    sendPageLog(
      messaging,
      "info",
      `No row for today in this timecard (${dates[0] ?? "none"} to ${dates.at(-1) ?? "none"}), so it was not used: ${maskTimecardUrl(location.href)}`,
    );
    return;
  }
  messaging
    .sendMessage({
      type: "kotdiff-timecard-viewed",
      timecardUrl: timecardUrlOf(location.href),
      pageUrl: maskTimecardUrl(location.href),
      errorWork,
    })
    .catch(console.error);
}

function renderMissingColumns(table: HTMLTableElement, labels: readonly string[]): void {
  const banner = createBannerElement();
  renderBannerLine(buildMissingColumnsLine(labels), banner);
  table.parentElement?.insertBefore(banner, table);
}

// Saves the month for the dashboard on every injection of this month's timecard.
// The dashboard keeps one month, so another month's page is not saved
function saveDashboardData(
  storage: StoragePort,
  tbody: HTMLTableSectionElement,
  statutoryOvertime: number | null,
  thisMonth: boolean,
): void {
  if (!thisMonth) {
    return;
  }
  const now = new Date();
  const dashboardData = toStorageData(
    rawRowsToWorkDays(parseKotTable(tbody), now),
    scrapeLeaveBalances(document),
    now.toISOString(),
    statutoryOvertime,
  );
  storage.setDashboardData(dashboardData).catch(console.error);
}

// 勤務中の行に対する推定値 (差分セル・退勤目安) を組み立てる
function buildInProgressCell(
  row: Element,
  inProgressData: InProgressRowData,
  cumulativeDiffBase: number,
): InProgressCellResult {
  const now = nowAsDecimalHours();
  const estimated = calcEstimatedWorkTime(inProgressData, now);
  const target = calcClockOutTarget(
    cumulativeDiffBase,
    estimated.workTime,
    now,
    DEFAULT_EXPECTED_HOURS,
  );

  const workCell = getCell(row, "ALL_WORK_MINUTE");
  if (workCell) {
    updateEstimatedWorkCell(workCell, estimated.workTime);
  }

  const estimatedCumulativeDiff = cumulativeDiffBase + estimated.workTime - DEFAULT_EXPECTED_HOURS;
  return {
    td: createInProgressDiffCell(estimatedCumulativeDiff),
    inProgress: { estimatedWorkTime: estimated.workTime, status: estimated.status },
    clockOutTarget: {
      remainingHours: target.remainingHours,
      // 日を跨ぐ目安は「7/3 4:40」のように翌日の日付付きで表示する
      targetLabel: formatClockOutTime(target.targetTime, new Date()),
    },
  };
}

export function createContentScriptService(
  storage: StoragePort,
  messaging: MessagingPort,
  timer: TimerPort = browserTimerAdapter,
  dom: DomReadyPort = browserDomAdapter,
): ContentScriptServiceInstance {
  // Guards against concurrent calls to run() before the DOM marker is written
  let injecting = false;

  function isAlreadyInjected(): boolean {
    // テーブル外の残骸(バナー等)で誤判定しないよう、対象テーブル内の
    // 差分ヘッダの有無だけを見る (issue #20)
    return dom.querySelector(`${TIMECARD_TABLE_SELECTOR} th.${KOTDIFF_MARKER_CLASS}`) !== null;
  }

  function inject(reinject: () => void): void {
    const table = dom.querySelector(TIMECARD_TABLE_SELECTOR);
    if (!(table instanceof HTMLTableElement)) {
      console.debug("[kotdiff] table not found");
      return;
    }

    const thead = table.querySelector("thead");
    const tbody = table.querySelector("tbody");
    if (!thead || !tbody) {
      console.debug("[kotdiff] thead/tbody not found");
      return;
    }

    // 再注入時に KOT 再描画で取り残されたバナーが残っていれば除去する (冪等性)
    for (const stale of dom.querySelectorAll(`div.${KOTDIFF_MARKER_CLASS}`)) {
      stale.remove();
    }

    injectStyles();

    const rows = tbody.querySelectorAll("tr");
    const missing = missingColumns(rows);
    if (missing.length > 0) {
      renderMissingColumns(table, missing);
      sendPageLog(messaging, "error", `Timecard table has no column: ${missing.join(", ")}`);
      return;
    }

    // Add diff header
    const headerRow = thead.querySelector("tr");
    const diffHeader = createDiffHeader();
    if (headerRow) {
      headerRow.append(diffHeader);
    }

    // Process body rows
    const rowInputs: RowInput[] = [];
    let displayCumulativeDiff = 0;
    let ipRow: Element | null = null;
    let ipDiffCell: HTMLTableCellElement | null = null;
    let ipCumulativeDiffBase = 0;
    let clockOutTarget: Exclude<BannerData["clockOutTarget"], undefined> = null;

    const now = new Date();
    const thisMonth = isThisMonthTimecard(rows, now);
    const ongoing = findCrossMidnightRow(rows, now);

    for (const row of rows) {
      const fixedWork = getCellValue(row, "FIXED_WORK_MINUTE");
      const actual = getCellValue(row, "ALL_WORK_MINUTE");
      const past = isDateTextBeforeJstDay(getCellText(row, "WORK_DAY"), now);
      // 日跨ぎ勤務中の行はエラー勤務扱いで isWorkingDay が false になるため別途検出する
      const crossMidnight = crossMidnightDataOf(ongoing, row);
      const working = isWorkingDay(row) || crossMidnight !== null;

      let inProgress: RowInput["inProgress"] = null;

      if (actual !== null && working) {
        displayCumulativeDiff += actual - DEFAULT_EXPECTED_HOURS;
        const td = createDiffCell(displayCumulativeDiff);
        const breakTime = getCellValue(row, "REST_MINUTE");
        if (breakTime !== null) {
          highlightBreakCellIfInsufficient(row, actual, breakTime);
        }
        rowInputs.push({ actual, fixedWork, working, inProgress, past });
        row.append(td);
      } else if (working) {
        const inProgressData = crossMidnight ?? detectSameDayInProgressRow(row, now);

        if (inProgressData) {
          ipRow = row;
          ipCumulativeDiffBase = displayCumulativeDiff;
          const result = buildInProgressCell(row, inProgressData, displayCumulativeDiff);
          ({ inProgress, clockOutTarget } = result);
          ipDiffCell = result.td;
          rowInputs.push({ actual, fixedWork, working, inProgress, past });
          row.append(result.td);
        } else {
          const td = createEmptyDiffCell();
          rowInputs.push({ actual, fixedWork, working, inProgress, past });
          row.append(td);
        }
      } else {
        const td = createEmptyDiffCell();
        rowInputs.push({ actual, fixedWork, working, inProgress, past });
        row.append(td);
      }
    }

    // Build banner
    const acc = accumulateRows(rowInputs);
    const statutoryOvertime = scrapeStatutoryOvertime(document);
    const bannerData = buildBannerData(acc, statutoryOvertime, clockOutTarget);
    const banner = createBannerElement();
    for (const line of buildBannerLines(bannerData)) {
      renderBannerLine(line, banner);
    }
    const errorWork = collectErrorWork(rows, ongoing);
    renderErrorWork(banner, errorWork);
    reportTimecard(
      messaging,
      rows,
      thisMonth,
      errorWork.map((day) => describeErrorWorkDay(day)),
    );
    table.parentElement?.insertBefore(banner, table);

    // Tooltips
    addColumnTooltips(table);

    // Periodic update for in-progress row
    if (ipRow && ipDiffCell) {
      const controller = createPeriodicUpdateController(timer);
      controller.start(ipRow, ipDiffCell, ipCumulativeDiffBase);
    }

    saveDashboardData(storage, tbody, statutoryOvertime, thisMonth);

    // The button saves the page too, so on another month it only opens the dashboard
    injectDashboardButton(table, storage, messaging, thisMonth);

    // KOT がテーブルを再描画すると差分列ごと消えるため、注入したヘッダの
    // 切断を監視して再注入する (issue #20)。observer は一度発火したら
    // 停止するので、run() 側のガードと合わせて無限ループにはならない
    if (diffHeader.isConnected) {
      timer.observeRemoval(diffHeader, () => {
        if (isAlreadyInjected()) {
          return;
        }
        reinject();
      });
    }
  }

  function run(): void {
    if (injecting || isAlreadyInjected()) {
      console.debug("[kotdiff] already injecting or injected");
      return;
    }
    injecting = true;

    if (dom.querySelector(TIMECARD_TABLE_SELECTOR)) {
      inject(run);
      injecting = false;
      return;
    }

    console.debug("[kotdiff] waiting for table");
    dom.waitForElement(
      TIMECARD_TABLE_SELECTOR,
      () => {
        inject(run);
        injecting = false;
      },
      {
        onTimeout: () => {
          console.debug("[kotdiff] table did not appear, giving up");
          injecting = false;
        },
      },
    );
  }

  return { run };
}
