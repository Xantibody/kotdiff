// 日付テキスト (例 "07/02（木）") が JST の now + dayOffset 日と一致するか。
// 画面 (KotDomHelpers) と保存 (WorkDayMapper) の両方の経路から使う
export function isDateTextOnJstDay(dateText: string, now: Date, dayOffset: number): boolean {
  const groups = /(?<month>\d{1,2})\/(?<day>\d{1,2})/u.exec(dateText)?.groups;
  if (!groups) {
    return false;
  }
  // KOT の表示日付は JST 基準のため、実行環境のタイムゾーンによらず JST で求める
  // （nowAsDecimalHours と同じ +9h 手法）
  const jstDay = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  jstDay.setUTCDate(jstDay.getUTCDate() + dayOffset);
  return (
    Number(groups.month) === jstDay.getUTCMonth() + 1 && Number(groups.day) === jstDay.getUTCDate()
  );
}
