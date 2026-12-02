// Fetches a KOT page with the browser's login cookies. Needs the host permission for
// kingoftime.jp. An expired session answers with the login page, not an error status
export async function fetchKotPage(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`KOT answered ${response.status} for the timecard`);
  }
  const html = await response.text();
  return html;
}
