import { describe, test, expect, vi } from "vite-plus/test";
import { render, screen } from "@testing-library/react";
import { SummaryCards } from "./SummaryCards";
import type { DashboardSummary } from "../../domain/aggregates/WorkMonth";

vi.setConfig({ testTimeout: 5000 });

function makeSummary(overrides: Partial<DashboardSummary> = {}): DashboardSummary {
  return {
    totalWorkDays: 20,
    workedDays: 10,
    remainingDays: 10,
    totalActual: 80,
    totalExpected: 80,
    cumulativeDiff: 0,
    totalOvertime: 0,
    totalNightOvertime: 0,
    avgWorkTime: 8,
    projectedTotal: 160,
    progressPercent: 100,
    leaveBalances: [],
    dailyRows: [],
    ...overrides,
  };
}

describe("SummaryCards", () => {
  test("renders all four card titles", () => {
    render(<SummaryCards summary={makeSummary()} />);
    expect(screen.getByText("時間貯金")).toBeInstanceOf(Element);
    expect(screen.getByText("残り日数")).toBeInstanceOf(Element);
    expect(screen.getByText("1日あたり平均")).toBeInstanceOf(Element);
    expect(screen.getByText("残業")).toBeInstanceOf(Element);
  });

  test("displays worked days out of total work days", () => {
    render(<SummaryCards summary={makeSummary({ workedDays: 5, totalWorkDays: 20 })} />);
    expect(screen.getByText("5日勤務済み / 20日")).toBeInstanceOf(Element);
  });

  test("displays remaining days", () => {
    render(<SummaryCards summary={makeSummary({ remainingDays: 7 })} />);
    expect(screen.getByText("7日")).toBeInstanceOf(Element);
  });

  test("displays positive cumulative diff in green", () => {
    render(<SummaryCards summary={makeSummary({ cumulativeDiff: 2 })} />);
    const diffText = screen.getByText("+2:00");
    expect(diffText.classList).toContain("text-green-600");
  });

  test("displays negative cumulative diff in red", () => {
    render(<SummaryCards summary={makeSummary({ cumulativeDiff: -1 })} />);
    const diffText = screen.getByText("-1:00");
    expect(diffText.classList).toContain("text-red-600");
  });

  test("shows overtime value", () => {
    render(<SummaryCards summary={makeSummary({ totalOvertime: 10 })} />);
    expect(screen.getByText("10:00")).toBeInstanceOf(Element);
  });

  test("shows normal badge when overtime is low", () => {
    render(<SummaryCards summary={makeSummary({ totalOvertime: 5 })} />);
    expect(screen.getByText("正常")).toBeInstanceOf(Element);
  });

  test("shows warning badge when overtime is between 80% and 100% of limit (45h)", () => {
    // 80% of 45 = 36, so 37 should trigger warning
    render(<SummaryCards summary={makeSummary({ totalOvertime: 37 })} />);
    expect(screen.getByText("注意")).toBeInstanceOf(Element);
  });

  test("shows destructive badge when overtime >= 45h", () => {
    render(<SummaryCards summary={makeSummary({ totalOvertime: 45 })} />);
    expect(screen.getByText("45時間超過")).toBeInstanceOf(Element);
  });

  test("shows night work always", () => {
    render(<SummaryCards summary={makeSummary({ totalOvertime: 5, totalNightOvertime: 2 })} />);
    // KOT の深夜残業列が空でも 22時以降の勤務を計上した値なので「深夜勤務」と表示する (issue #44)
    expect(screen.getByText("深夜勤務")).toBeInstanceOf(Element);
    expect(screen.getByText("2:00")).toBeInstanceOf(Element);
  });

  test("shows dash for avg when no days worked", () => {
    render(<SummaryCards summary={makeSummary({ workedDays: 0, avgWorkTime: 0 })} />);
    expect(screen.getByText("-")).toBeInstanceOf(Element);
  });

  test("shows 目標クリア済み when remaining required hours <= 0", () => {
    // remainingDays=10, cumulativeDiff=100 (way over) => remainingRequired = 10*8 - 100 = -20 <= 0
    render(<SummaryCards summary={makeSummary({ remainingDays: 10, cumulativeDiff: 100 })} />);
    expect(screen.getByText("目標クリア済み")).toBeInstanceOf(Element);
  });
});
