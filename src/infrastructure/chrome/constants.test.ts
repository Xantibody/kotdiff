import { describe, test, expect, vi } from "vite-plus/test";
import { readFile } from "node:fs/promises";

import { KOT_URL, KOT_URL_PATTERN } from "./constants";

vi.setConfig({ testTimeout: 5000 });

async function readManifestMatches(filename: string): Promise<string[]> {
  const manifestPath = `${import.meta.dirname}/../../../${filename}`;
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as {
    readonly content_scripts: readonly { readonly matches: readonly string[] }[];
  };
  return manifest.content_scripts.flatMap((cs) => cs.matches);
}

describe("KOT URL constants", () => {
  // content_scripts の matches と queryByUrl のパターンが食い違うと、
  // 開いている KOT タブに一致せず常に新規タブが開かれてしまう (issue #18)
  test("manifest.chrome.json content_scripts include KOT_URL_PATTERN", async () => {
    expect.hasAssertions();
    await expect(readManifestMatches("manifest.chrome.json")).resolves.toContain(KOT_URL_PATTERN);
  });

  test("manifest.firefox.json content_scripts include KOT_URL_PATTERN", async () => {
    expect.hasAssertions();
    await expect(readManifestMatches("manifest.firefox.json")).resolves.toContain(KOT_URL_PATTERN);
  });

  test("points KOT_URL to the actual KOT domain", () => {
    expect(KOT_URL).toBe("https://s2.ta.kingoftime.jp/admin");
  });
});
