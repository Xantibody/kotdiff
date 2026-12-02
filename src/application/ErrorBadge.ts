import type { TimecardCheck } from "../domain/value-objects/TimecardCheck";
import type { ActionBadge } from "../infrastructure/chrome/ports/ActionPort";

const ERROR_COLOR = "#d32f2f";
const UNKNOWN_COLOR = "#9e9e9e";

// The badge on the toolbar icon. A logged-out check shows "?" rather than nothing,
// so it does not read as a month without error days
export function errorBadge(check: TimecardCheck): ActionBadge {
  if (check.kind === "loggedOut") {
    return {
      text: "?",
      color: UNKNOWN_COLOR,
      title: "KotDiff: KOT にログインすると確認を再開します",
    };
  }
  const days = check.errorWork.length;
  if (days === 0) {
    return { text: "", color: ERROR_COLOR, title: "KotDiff" };
  }
  return {
    text: String(days),
    color: ERROR_COLOR,
    title: `KotDiff: エラー勤務 ${days}日`,
  };
}
