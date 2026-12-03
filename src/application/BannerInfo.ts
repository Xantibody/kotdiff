import { formatHM, formatDiff, isDiffNegative } from "../domain/value-objects/WorkDuration";
import { DEFAULT_EXPECTED_HOURS, OVERTIME_LIMIT } from "../domain/constants";
import type { AccumulateResult } from "../domain/aggregates/WorkMonth";
import type {
  TimeRecordError,
  TimeRecordErrorKind,
} from "../domain/services/TimeRecordErrorDetector";

interface Segment {
  readonly text: string;
  readonly bold?: boolean;
  readonly color?: string;
}

export type BannerLine = readonly Segment[];

export interface BannerData {
  readonly remainingDays: number;
  readonly remainingRequired: number;
  readonly avgPerDay: number;
  readonly cumulativeDiff: number;
  readonly currentOvertime: number;
  // 勤務中のときの貯金±0 退勤目安 (issue #53)。targetLabel は表示用（例 "19:24"、日跨ぎは "7/3 4:40"）
  readonly clockOutTarget?: {
    readonly remainingHours: number;
    readonly targetLabel: string;
  } | null;
}

// エラー勤務 (打刻漏れ等) の日と、打刻の並びから見つけた誤り (issue #45, #52)
export interface ErrorWorkDay {
  // 日付セルの表記のまま (例 "02/06（金）")
  readonly date: string;
  readonly errors: readonly TimeRecordError[];
}

// バナーの折りたたみ。summary が見出し、items が開いたときの 1 日 1 行
export interface ErrorWorkNotice {
  readonly summary: string;
  readonly items: readonly string[];
}

// KOT の表と同じく 2 桁の時で書き、表のどの打刻かを見つけやすくする
function formatPunchTime(time: number): string {
  const totalMinutes = Math.round(time * 60);
  const h = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, "0");
  const m = (totalMinutes % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

const ERROR_WORDING: Readonly<Record<TimeRecordErrorKind, string>> = {
  "no-records": "打刻がない（休暇申請の承認待ち?）",
  "missing-clock-out": "出勤の退勤打刻がない",
  "missing-clock-in": "退勤の前に出勤打刻がない",
  "duplicate-clock-in": "出勤が重複（前の出勤の退勤がない）",
  "missing-break-end": "休憩開始の終了打刻がない",
  "missing-break-start": "休憩終了の前に休憩開始がない",
  "duplicate-break-start": "休憩開始が重複（前の休憩の終了がない）",
  "break-outside-work": "勤務時間外の休憩開始",
};

function describeError({ kind, time }: TimeRecordError): string {
  return time === null ? ERROR_WORDING[kind] : `${formatPunchTime(time)} ${ERROR_WORDING[kind]}`;
}

// One line per error day: the date as the table writes it, then what is wrong with its punches
export function describeErrorWorkDay({ date, errors }: ErrorWorkDay): string {
  return errors.length === 0
    ? `${date} 原因不明（打刻の順番は正しい）`
    : `${date} ${errors.map((error) => describeError(error)).join("、")}`;
}

// エラー勤務は KOT が労働時間を計上しないので時間貯金に入らない。直すまでずれることを、
// どの日のどの打刻が原因かと合わせて知らせる (issue #45, #52)
export function buildErrorWorkNotice(days: readonly ErrorWorkDay[]): ErrorWorkNotice | null {
  if (days.length === 0) {
    return null;
  }
  return {
    summary: `⚠ エラー勤務 ${days.length}日は修正されるまで時間貯金に反映されません`,
    items: days.map((day) => describeErrorWorkDay(day)),
  };
}

// Shown instead of the numbers when the table lacks a column the diff needs. Numbers from such
// a table would all be wrong (every day unworked), so none are shown
export function buildMissingColumnsLine(labels: readonly string[]): BannerLine {
  const names = labels.map((label) => `「${label}」`).join("");
  return [
    {
      text: `⚠ KotDiff: 勤怠の表に${names}の列が無いので、差分を計算できません。KOT の表示項目を確かめてください`,
      bold: true,
      color: "red",
    },
  ];
}

// 月次集計からバナー表示用の値を組み立てる
export function buildBannerData(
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

export function buildBannerLines(data: BannerData): BannerLine[] {
  const lines: BannerLine[] = [];

  // 必要時間の行
  if (data.remainingRequired <= 0) {
    // 余裕あり — 目標クリア済み、1日あたり平均は不要
    lines.push([
      {
        text: `📅 残り ${data.remainingDays}日 ／ 余剰 ${formatHM(data.remainingRequired)}`,
        bold: true,
      },
      { text: " 🎉 今月の目標クリア済み" },
    ]);
  } else if (data.remainingDays === 0) {
    // 月末に未達 — 割る日数がないため「平均 0:00」ではなく不足として表示 (issue #26)
    lines.push([
      {
        text: `📅 残り 0日 ／ 不足 ${formatHM(data.remainingRequired)}`,
        bold: true,
        color: "red",
      },
    ]);
  } else {
    lines.push([
      {
        text: `📅 残り ${data.remainingDays}日 ／ 必要時間 ${formatHM(data.remainingRequired)}`,
        bold: true,
      },
      { text: "（1日あたり平均 " },
      { text: formatHM(data.avgPerDay), bold: true },
      { text: "）" },
    ]);
  }

  // 時間貯金
  lines.push([
    { text: "💰 現在の時間貯金: " },
    {
      text: formatDiff(data.cumulativeDiff),
      color: isDiffNegative(data.cumulativeDiff) ? "red" : "green",
    },
  ]);

  // 勤務中は貯金±0 で帰れる目安を出す。以後休憩を取らない前提の概算 (issue #53)
  if (data.clockOutTarget) {
    const { remainingHours, targetLabel } = data.clockOutTarget;
    if (remainingHours > 0) {
      lines.push([
        { text: `🏠 あと ${formatHM(remainingHours)} で貯金±0（` },
        { text: `退勤目安 ${targetLabel}`, bold: true },
        { text: "）" },
      ]);
    } else {
      lines.push([
        { text: "🏠 本日分の目標達成済み（今退勤すると貯金 " },
        { text: formatDiff(-remainingHours), color: "green", bold: true },
        { text: "）" },
      ]);
    }
  }

  // 残業警告（ケース2, 3 は同じ位置に条件分岐で表示）
  if (data.currentOvertime >= OVERTIME_LIMIT) {
    lines.push([
      { text: `⚠ 残業 ${formatHM(data.currentOvertime)} — 45時間超過`, color: "red", bold: true },
    ]);
  } else if (data.currentOvertime > OVERTIME_LIMIT * 0.8 && data.remainingDays > 0) {
    const maxDaily =
      DEFAULT_EXPECTED_HOURS + (OVERTIME_LIMIT - data.currentOvertime) / data.remainingDays;
    lines.push([
      {
        text: `⚠ 残業 ${formatHM(data.currentOvertime)} — 1日 ${formatHM(maxDaily)} 以下で45時間超過を回避可能`,
        color: "orange",
        bold: true,
      },
    ]);
  }

  return lines;
}
