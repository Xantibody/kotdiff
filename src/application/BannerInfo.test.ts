import { describe, test, expect, vi } from "vite-plus/test";
import { buildBannerLines } from "./BannerInfo";
import type { BannerLine } from "./BannerInfo";

import { defined } from "../test-utils";

vi.setConfig({ testTimeout: 5000 });

function lineText(line: BannerLine): string {
  return line.map((s) => s.text).join("");
}

function lineHasColor(line: BannerLine, color: string): boolean {
  return line.some((s) => s.color === color);
}

describe("buildBannerLines", () => {
  describe("normal case (remaining days, low overtime)", () => {
    const lines = buildBannerLines({
      remainingDays: 10,
      remainingRequired: 80,
      avgPerDay: 8,
      cumulativeDiff: 0,
      currentOvertime: 20,
    });

    test("returns two lines", () => {
      expect(lines).toHaveLength(2);
    });

    test("first line shows remaining days, required time and daily average", () => {
      const first = lineText(defined(lines[0]));
      expect(first).toContain("残り 10日");
      expect(first).toContain("80:00");
      expect(first).toContain("8:00");
    });

    test("second line shows the time savings in green", () => {
      const second = defined(lines[1]);
      expect(lineText(second)).toContain("時間貯金");
      expect(lineText(second)).toContain("+0:00");
      expect(lineHasColor(second, "green")).toBe(true);
    });
  });

  describe("goal cleared case (remainingRequired <= 0)", () => {
    const lines = buildBannerLines({
      remainingDays: 5,
      remainingRequired: 0,
      avgPerDay: 0,
      cumulativeDiff: 40,
      currentOvertime: 30,
    });

    test("returns two lines with the time savings second", () => {
      expect(lines).toHaveLength(2);
      expect(lineText(defined(lines[1]))).toContain("時間貯金");
    });

    test("first line shows remaining days, surplus and cleared", () => {
      const first = lineText(defined(lines[0]));
      expect(first).toContain("残り 5日");
      expect(first).toContain("余剰");
      expect(first).toContain("0:00");
      expect(first).toContain("クリア済み");
    });

    test("first line omits daily average and required time", () => {
      const first = lineText(defined(lines[0]));
      expect(first).not.toContain("1日あたり平均");
      expect(first).not.toContain("必要時間");
    });
  });

  describe("goal cleared with surplus (remainingRequired < 0)", () => {
    const lines = buildBannerLines({
      remainingDays: 5,
      remainingRequired: -5,
      avgPerDay: 0,
      cumulativeDiff: 45,
      currentOvertime: 30,
    });

    test("returns two lines with the time savings second", () => {
      expect(lines).toHaveLength(2);
      expect(lineText(defined(lines[1]))).toContain("時間貯金");
    });

    test("first line shows the surplus as a positive time and cleared", () => {
      const first = lineText(defined(lines[0]));
      expect(first).toContain("残り 5日");
      expect(first).toContain("余剰");
      expect(first).toContain("5:00");
      expect(first).not.toContain("-5");
      expect(first).toContain("クリア済み");
    });

    test("first line omits required time and daily average", () => {
      const first = lineText(defined(lines[0]));
      expect(first).not.toContain("必要時間");
      expect(first).not.toContain("1日あたり平均");
    });
  });

  test("projectedOvertime = 45 (exactly 45h → overtime warning)", () => {
    const lines = buildBannerLines({
      remainingDays: 5,
      remainingRequired: 40,
      avgPerDay: 8,
      cumulativeDiff: 0,
      currentOvertime: 45,
    });
    expect(lines).toHaveLength(3);
    expect(lineHasColor(defined(lines[2]), "red")).toBe(true);
    expect(lineText(defined(lines[2]))).toContain("45時間超過");
    expect(lineText(defined(lines[2]))).not.toContain("回避可能");
  });

  test("projectedOvertime = 36.01 (80%+ → avoidance suggestion)", () => {
    const lines = buildBannerLines({
      remainingDays: 10,
      remainingRequired: 80,
      avgPerDay: 8,
      cumulativeDiff: 0,
      currentOvertime: 36.01,
    });
    expect(lines).toHaveLength(3);
    expect(lineHasColor(defined(lines[2]), "orange")).toBe(true);
    expect(lineText(defined(lines[2]))).toContain("回避可能");
    // maxDaily = 8 + (45 - 36.01) / 10 = 8.899 → 8:54
    expect(lineText(defined(lines[2]))).toContain("8:54");
  });

  test("projectedOvertime = 36 (exactly 80% → no warning)", () => {
    const lines = buildBannerLines({
      remainingDays: 10,
      remainingRequired: 80,
      avgPerDay: 8,
      cumulativeDiff: 0,
      currentOvertime: 36,
    });
    expect(lines).toHaveLength(2);
  });

  test("negative cumulativeDiff shows red color", () => {
    const lines = buildBannerLines({
      remainingDays: 5,
      remainingRequired: 40,
      avgPerDay: 8,
      cumulativeDiff: -3,
      currentOvertime: 10,
    });
    expect(lineHasColor(defined(lines[1]), "red")).toBe(true);
    expect(lineText(defined(lines[1]))).toContain("-");
  });

  test("remainingDays = 0, projectedOvertime = 40 (end of month, 80%+ but no remaining days → no warning)", () => {
    const lines = buildBannerLines({
      remainingDays: 0,
      remainingRequired: 0,
      avgPerDay: 0,
      cumulativeDiff: 0,
      currentOvertime: 40,
    });
    expect(lines).toHaveLength(2);
  });

  test("remainingDays=0 with unmet required time omits the meaningless avg (issue #26)", () => {
    const lines = buildBannerLines({
      remainingDays: 0,
      remainingRequired: 5,
      avgPerDay: 0,
      cumulativeDiff: -5,
      currentOvertime: 0,
    });
    const first = lineText(defined(lines[0]));
    expect(first).toContain("残り 0日");
    expect(first).toContain("不足 5:00");
    expect(first).not.toContain("1日あたり平均");
  });

  test("shows clock-out target while working (issue #53)", () => {
    const lines = buildBannerLines({
      remainingDays: 5,
      remainingRequired: 40,
      avgPerDay: 8,
      cumulativeDiff: 2,
      currentOvertime: 0,
      clockOutTarget: { remainingHours: 5, targetLabel: "15:00" },
    });
    const line = lines.find((l) => lineText(l).includes("退勤目安"));
    expect(line).toBeDefined();
    const text = lineText(defined(line));
    expect(text).toContain("あと 5:00 で貯金±0");
    expect(text).toContain("退勤目安 15:00");
  });

  test("shows achieved note when clock-out target is already met", () => {
    const lines = buildBannerLines({
      remainingDays: 5,
      remainingRequired: 40,
      avgPerDay: 8,
      cumulativeDiff: 5,
      currentOvertime: 0,
      clockOutTarget: { remainingHours: -1, targetLabel: "13:00" },
    });
    const line = lines.find((l) => lineText(l).includes("本日分の目標達成済み"));
    expect(line).toBeDefined();
    expect(lineText(defined(line))).toContain("今退勤すると貯金 +1:00");
  });

  test("no clock-out line when not in progress", () => {
    const lines = buildBannerLines({
      remainingDays: 5,
      remainingRequired: 40,
      avgPerDay: 8,
      cumulativeDiff: 0,
      currentOvertime: 0,
    });
    expect(lines.some((l) => lineText(l).includes("退勤目安"))).toBe(false);
  });
});
