// ビルドした拡張を agent-browser で本物の Chrome に読み込み、合成した KOT のページ
// (kot-fixture.html) に差分列・バナー・ダッシュボードが出るかを確かめる。
// dist/ は先にビルドしておく (pnpm e2e がビルドしてから呼ぶ)
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { cp, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";

const SESSION = `kotdiff-e2e-${process.pid}`;
// KOT の外で content script を動かすため、fixture を配る先を manifest の matches に足す
const FIXTURE_MATCH = "http://127.0.0.1/*";

interface Manifest {
  readonly content_scripts: readonly { readonly matches: string[] }[];
  host_permissions?: string[];
}

// What KOT answers once the session has expired: a page without the timecard
const LOGIN_PAGE = "<!doctype html><title>ログイン</title><form></form>";

type Report = Readonly<Record<string, string>>;

interface Fixture {
  readonly url: string;
  readonly close: () => void;
}

async function browser(...args: readonly string[]): Promise<string> {
  const child = spawn("agent-browser", ["--session", SESSION, ...args], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [stdout, [code]] = await Promise.all([
    text(child.stdout),
    once(child, "close") as Promise<[number | null]>,
  ]);
  if (code !== 0) {
    throw new Error(`agent-browser ${args.join(" ")} exited with ${String(code)}`);
  }
  return stdout;
}

// agent-browser は eval の値を JSON で出し、式自身も JSON 文字列を返すので 2 回読む
async function evaluate(expression: string): Promise<Report> {
  const raw: unknown = JSON.parse(await browser("eval", expression));
  if (typeof raw !== "string") {
    throw new TypeError(`unexpected eval output: ${String(raw)}`);
  }
  return JSON.parse(raw) as Report;
}

// dist/ を一時ディレクトリに写し、写した manifest にだけ fixture の URL を足す
async function prepareExtension(): Promise<string> {
  const created = await mkdtemp(path.join(tmpdir(), "kotdiff-e2e-"));
  // Chrome は実パスで拡張の ID を決める。macOS の tmpdir はシンボリックリンクを挟む
  const dir = await realpath(created);
  await cp("dist", dir, { recursive: true });
  const manifestPath = path.join(dir, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Manifest;
  for (const script of manifest.content_scripts) {
    script.matches.push(FIXTURE_MATCH);
  }
  // The background check fetches the fixture as it would fetch KOT, which needs the host permission
  manifest.host_permissions = [FIXTURE_MATCH];
  await writeFile(manifestPath, JSON.stringify(manifest));
  return dir;
}

// Chrome は展開した拡張の ID を絶対パスの SHA-256 から決める (先頭 16 バイトの 16 進を a〜p に置き換える)
function extensionId(dir: string): string {
  const hex = createHash("sha256").update(dir).digest("hex").slice(0, 32);
  return hex.replaceAll(/[\da-f]/gu, (c) => String.fromCodePoint(97 + Number.parseInt(c, 16)));
}

// The extension compares each row's date with the real clock: a blank day before today is no
// longer a remaining day, and only a timecard with today's row is saved and counted on the badge.
// So the fixture's February is moved so that its blank day, 02/05, is today (JST): the worked
// days fall before it and the error day after it, whenever the test runs
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIXTURE_TODAY = 5;

function fixtureDate(day: string): string {
  const jst = new Date(Date.now() + JST_OFFSET_MS + (Number(day) - FIXTURE_TODAY) * DAY_MS);
  const mm = String(jst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(jst.getUTCDate()).padStart(2, "0");
  return `${mm}/${dd}`;
}

async function serveFixture(): Promise<Fixture> {
  const original = await readFile(new URL("kot-fixture.html", import.meta.url), "utf8");
  const html = original.replaceAll(
    />02\/(?<day>\d{2})/gu,
    (_match, day: string) => `>${fixtureDate(day)}`,
  );
  const emptied = html.replace(
    '<td id="statutory-overtime">2.00</td>',
    '<td id="statutory-overtime"></td>',
  );
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const query = new URL(req.url ?? "/", "http://127.0.0.1").searchParams;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    if (query.get("page") === "login") {
      res.end(LOGIN_PAGE);
      return;
    }
    res.end(query.get("statutory") === "empty" ? emptied : html);
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/kot-fixture.html`,
    close: () => {
      server.close();
    },
  };
}

const failures: string[] = [];

function check(label: string, actual: string | undefined, expected: string): void {
  const ok = actual === expected;
  process.stdout.write(`${ok ? "  ok  " : "  FAIL"} ${label}: ${String(actual)}\n`);
  if (!ok) {
    failures.push(`${label}: expected ${expected}, got ${String(actual)}`);
  }
}

async function openKotPage(url: string): Promise<void> {
  await browser("open", url);
  await browser("wait", "th.kotdiff-injected");
}

async function readDashboard(extension: string): Promise<string> {
  await browser("open", `chrome-extension://${extensionId(extension)}/dashboard.html`);
  await browser("wait", "--text", "時間貯金");
  const { body = "" } = await evaluate(`JSON.stringify({ body: document.body.innerText })`);
  return body;
}

function overtimeOf(dashboard: string): string | undefined {
  return /残業合計\n+(?<v>\S+)/u.exec(dashboard)?.groups?.v;
}

async function checkKotPage(url: string): Promise<void> {
  process.stdout.write("KOT の画面:\n");
  await openKotPage(url);
  const page = await evaluate(`JSON.stringify({
    header: document.querySelector("th.kotdiff-injected")?.textContent?.trim(),
    diffs: [...document.querySelectorAll("td.kotdiff-injected")].map((td) => td.textContent).join(" | "),
    shortBreak: document.querySelector("#row-0204 td[data-ht-sort-index=REST_MINUTE]")?.style.backgroundColor,
    banner: document.querySelector("div.kotdiff-injected")?.innerText,
    errorItems: [...document.querySelectorAll("div.kotdiff-injected details li")].map((li) => li.textContent).join(" | "),
  })`);
  check("差分列の見出し", page.header, "差分");
  check(
    "累計差分 (日曜・未打刻・エラー勤務の日は空)",
    page.diffs,
    " | +0:00 | +1:30 | +0:00 |  | ",
  );
  check("6 時間超で休憩 30 分の日は警告色", page.shortBreak, "rgb(255, 204, 204)");
  check(
    "バナー (エラー勤務は件数だけ見え、一覧は畳んである)",
    page.banner,
    [
      "📅 残り 1日 ／ 必要時間 8:00（1日あたり平均 8:00）",
      "💰 現在の時間貯金: +0:00",
      "⚠ エラー勤務 1日は修正されるまで時間貯金に反映されません",
      "📊 ダッシュボード",
    ].join("\n"),
  );
  check(
    "エラー勤務の一覧は日・時刻・打刻を書く",
    page.errorItems,
    `${fixtureDate("06")}（金） 09:00 出勤の退勤打刻がない`,
  );
}

// 保存は 2 か所にある。content script の注入と、ダッシュボードボタンの押下 (#66 で片方だけ壊れた)。
// ボタンを押すと、注入で保存したデータをボタンの保存が上書きするので、こちらはボタンの保存を見る
async function checkDashboardFromButton(extension: string): Promise<void> {
  process.stdout.write("\nダッシュボード (ボタンから保存):\n");
  await browser("find", "text", "📊 ダッシュボード", "click");
  // ボタンの処理は storage への書き込みを待ってからタブを開く。書き込みが終わるまで待つ
  await browser("wait", "1000");
  const dashboard = await readDashboard(extension);
  check("時間貯金", /時間貯金\n(?<v>\S+)/u.exec(dashboard)?.groups?.v, "+0:00");
  check(
    "勤務日数",
    /(?<v>\d+日勤務済み \/ \d+日)/u.exec(dashboard)?.groups?.v,
    "3日勤務済み / 4日",
  );
  // 日別の合計 (1:30) ではなく、フレックスの月次集計の基準外労働時間 (2:00) を使う
  check("残業合計は基準外労働時間", overtimeOf(dashboard), "2:00");
}

// 基準外労働時間のセルが空なのは、まだ基準時間を超えていない月の途中。残業は 0 で、日別の合計ではない
async function checkEmptyStatutoryOvertime(extension: string, url: string): Promise<void> {
  process.stdout.write("\nダッシュボード (基準外労働時間のセルが空):\n");
  await openKotPage(`${url}?statutory=empty`);
  check("残業合計は 0", overtimeOf(await readDashboard(extension)), "0:00");
}

// Points the saved timecard URL at the fixture, fires the 15-minute alarm at once, and waits
// for the badge. Runs on an extension page, which can reach the alarms and the badge.
// Opening the fixture already set the badge, so it is cleared first
async function badgeAfterCheck(timecardUrl: string, expected: string): Promise<string | undefined> {
  const { badge } = await evaluate(`(async () => {
    await chrome.action.setBadgeText({ text: "" });
    // Keeps what the checks saved before, as the extension's own writes do
    const { kotdiff_error_check: saved } = await chrome.storage.local.get("kotdiff_error_check");
    await chrome.storage.local.set({
      kotdiff_error_check: { ...saved, enabled: true, timecardUrl: ${JSON.stringify(timecardUrl)} },
    });
    await chrome.alarms.create("kotdiff-error-check", { when: Date.now() });
    const deadline = Date.now() + 10000;
    let badge = await chrome.action.getBadgeText({});
    while (badge !== ${JSON.stringify(expected)} && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      badge = await chrome.action.getBadgeText({});
    }
    return JSON.stringify({ badge });
  })()`);
  return badge;
}

// Chrome reads the fetched timecard in the offscreen document; this runs that whole path
async function checkBackgroundCheck(extension: string, url: string): Promise<void> {
  process.stdout.write("\nアイコンのバッジ:\n");
  await browser("open", `chrome-extension://${extensionId(extension)}/dashboard.html`);
  const viewed = await evaluate(
    `(async () => JSON.stringify({ badge: await chrome.action.getBadgeText({}) }))()`,
  );
  check("KOT を開いたときのエラー勤務の日数", viewed.badge, "1");
  check("エラー勤務の日数", await badgeAfterCheck(url, "1"), "1");
  check("ログインが切れていたら ?", await badgeAfterCheck(`${url}?page=login`, "?"), "?");
}

// Waits until the page has drawn at least `count` elements matching the selector, and returns
// their text. The pages render with React after the storage reads finish
async function textsOf(selector: string, count: number): Promise<readonly string[]> {
  const { texts } = await evaluate(`(async () => {
    const deadline = Date.now() + 10000;
    let found = [];
    while (found.length < ${count} && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      found = [...document.querySelectorAll(${JSON.stringify(selector)})];
    }
    return JSON.stringify({ texts: JSON.stringify(found.map((element) => element.textContent)) });
  })()`);
  return JSON.parse(texts ?? "[]") as string[];
}

// The two checks above are written to the log; the debug page lists them newest first and
// the popup shows the newest under its switch
async function checkDebugLog(extension: string): Promise<void> {
  process.stdout.write("\nデバッグ画面とポップアップ:\n");
  const base = `chrome-extension://${extensionId(extension)}`;
  await browser("open", `${base}/debug.html`);
  const [newest, before] = await textsOf("li > span:nth-of-type(2)", 2);
  // The mock server's port differs on each run
  check(
    "最新のログ",
    newest?.replace(/127\.0\.0\.1:\d+/u, "127.0.0.1:PORT"),
    'Got the login page. Log in to KOT to resume (got "ログイン" from http://127.0.0.1:PORT/kot-fixture.html?page=login)',
  );
  check("その前のログ", before, "1 error day: 12/04（金） 09:00 出勤の退勤打刻がない");
  await browser("open", `${base}/popup.html`);
  const [state] = await textsOf('[role="switch"][aria-checked="true"]', 1);
  check("ポップアップのスイッチは ON", state === undefined ? "OFF" : "ON", "ON");
  // The login page that came last keeps the days the check before it found
  const [day] = await textsOf("section li", 1);
  check("ポップアップのエラー勤務", day, "12/04（金） 09:00 出勤の退勤打刻がない");
  const [last] = await textsOf("section p.text-red-600", 1);
  // The line starts with the time of the entry, which differs on each run
  check(
    "ポップアップの最終確認",
    last?.replace(/^最終確認 \S+：/u, ""),
    "確認できませんでした。詳しくはデバッグ画面を見てください",
  );
}

async function main(): Promise<void> {
  const extension = await prepareExtension();
  const fixture = await serveFixture();
  try {
    // 拡張は起動のときにしか読み込めないので、最初の 1 回で渡す
    await browser("--extension", extension, "open", "about:blank");
    await checkKotPage(fixture.url);
    await checkDashboardFromButton(extension);
    await checkEmptyStatutoryOvertime(extension, fixture.url);
    await checkBackgroundCheck(extension, fixture.url);
    await checkDebugLog(extension);
  } finally {
    await browser("close");
    fixture.close();
  }

  if (failures.length > 0) {
    process.stderr.write(`\n${failures.length} check(s) failed:\n${failures.join("\n")}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write("\nAll end-to-end checks passed.\n");
}

await main();
