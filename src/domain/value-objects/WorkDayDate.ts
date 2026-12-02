// 日付テキスト (例 "07/02（木）") の月と日。年は KOT の日付テキストに無い
function parseMonthDay(dateText: string): { readonly month: number; readonly day: number } | null {
  const groups = /(?<month>\d{1,2})\/(?<day>\d{1,2})/u.exec(dateText)?.groups;
  return groups ? { month: Number(groups.month), day: Number(groups.day) } : null;
}

// KOT の表示日付は JST 基準のため、実行環境のタイムゾーンによらず JST で求める
// （nowAsDecimalHours と同じ +9h 手法）
function jstDayOf(now: Date, dayOffset: number): Date {
  const jstDay = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  jstDay.setUTCDate(jstDay.getUTCDate() + dayOffset);
  return jstDay;
}

// 日付テキストが JST の now + dayOffset 日と一致するか。
// 画面 (KotDomHelpers) と保存 (WorkDayMapper) の両方の経路から使う
export function isDateTextOnJstDay(dateText: string, now: Date, dayOffset: number): boolean {
  const date = parseMonthDay(dateText);
  if (!date) {
    return false;
  }
  const jstDay = jstDayOf(now, dayOffset);
  return date.month === jstDay.getUTCMonth() + 1 && date.day === jstDay.getUTCDate();
}

// 日付テキストが JST の今日より前か。年が無いので、半年より前の月は前年ではなく
// 前の月とみなす（タイムカードは 1 か月分なので、12 月と 1 月を跨いでも正しく並ぶ）
export function isDateTextBeforeJstDay(dateText: string, now: Date): boolean {
  const date = parseMonthDay(dateText);
  if (!date) {
    return false;
  }
  const today = jstDayOf(now, 0);
  const monthsAhead = (date.month - (today.getUTCMonth() + 1) + 12) % 12;
  if (monthsAhead === 0) {
    return date.day < today.getUTCDate();
  }
  return monthsAhead > 6;
}
