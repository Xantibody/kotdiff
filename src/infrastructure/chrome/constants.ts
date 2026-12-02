export const DASHBOARD_DATA_KEY = "kotdiff_dashboard_data";
export const ERROR_CHECK_KEY = "kotdiff_error_check";
// Connection between Chrome's service worker and the offscreen document that reads the timecard
export const TIMECARD_PORT_NAME = "kotdiff-timecard";

export const KOT_URL = "https://s2.ta.kingoftime.jp/admin";
export const KOT_URL_PATTERN = "*://*.kingoftime.jp/*";
// The optional host permission the 15-minute check fetches the timecard with
export const KOT_ORIGINS: readonly string[] = ["https://*.kingoftime.jp/*"];
export const ERROR_CHECK_LOG_KEY = "kotdiff_error_check_log";
// The alarm that runs the error check every 15 minutes
export const ERROR_CHECK_ALARM = "kotdiff-error-check";
