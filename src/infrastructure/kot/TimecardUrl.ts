const KOT_HOST_SUFFIX = ".kingoftime.jp";
const TIMECARD_PAGE_ID = "/working/monthly_individual_working_list";

// The URL to fetch this month's timecard again, taken from the timecard page the user opened.
// KOT puts the login session in the path (/admin/<token>), so the URL works only while
// that session lasts
// AIDEV-NOTE: the query is kept whole. KOT adds a key with a random name and value, and
// answers a URL without it (only page_id kept) with a page that has no timecard
export function timecardUrlOf(href: string): string | null {
  const url = new URL(href);
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(KOT_HOST_SUFFIX) ||
    !/^\/admin\/[^/]+$/u.test(url.pathname) ||
    url.searchParams.get("page_id") !== TIMECARD_PAGE_ID
  ) {
    return null;
  }
  url.hash = "";
  return url.href;
}

// Shows only both ends of the session token in a KOT URL, so a log line or a screenshot of
// the debug page does not hand the session out
export function maskTimecardUrl(url: string): string {
  return url.replace(/\/admin\/(?<token>[^/?#]+)/u, (_match, token: string) => {
    const shown = token.length <= 8 ? "…" : `${token.slice(0, 4)}…${token.slice(-4)}`;
    return `/admin/${shown}`;
  });
}
