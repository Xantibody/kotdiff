// Fetches a KOT page with the browser's login cookies. Needs the host permission for
// kingoftime.jp. An expired session answers with the login page, not an error status
export interface KotPage {
  readonly html: string;
  // Where the page came from after redirects, which tells a redirect to the login page apart
  readonly url: string;
}

export async function fetchKotPage(url: string): Promise<KotPage> {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`KOT answered ${response.status} for the timecard`);
  }
  return { html: await response.text(), url: response.url };
}
