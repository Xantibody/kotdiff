import { Clock, CalendarDays, TrendingUp, AlertTriangle } from "lucide-react";
import type { ReactElement } from "react";
import type { DashboardSummary } from "../../domain/aggregates/WorkMonth";
import { DEFAULT_EXPECTED_HOURS, OVERTIME_LIMIT } from "../../domain/constants";
import { formatDiff, formatHM } from "../../domain/value-objects/WorkDuration";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { SemicircleProgress } from "./SemicircleProgress";

interface SummaryCardsProps {
  readonly summary: DashboardSummary;
}

export function SummaryCards({ summary }: SummaryCardsProps): ReactElement {
  const remainingRequired = summary.remainingDays * DEFAULT_EXPECTED_HOURS - summary.cumulativeDiff;

  // 残業量に応じたバッジ (ネストした三項演算子を避けるため変数に抽出)
  let overtimeBadge: ReactElement;
  if (summary.totalOvertime >= OVERTIME_LIMIT) {
    overtimeBadge = <Badge variant="destructive">45時間超過</Badge>;
  } else if (summary.totalOvertime > OVERTIME_LIMIT * 0.8) {
    overtimeBadge = <Badge variant="warning">注意</Badge>;
  } else {
    overtimeBadge = <Badge variant="success">正常</Badge>;
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">時間貯金</CardTitle>
          <span className="text-gray-500">
            <Clock size={16} />
          </span>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <div
                className={`text-2xl font-bold ${summary.cumulativeDiff >= 0 ? "text-green-600" : "text-red-600"}`}
              >
                {formatDiff(summary.cumulativeDiff)}
              </div>
              <p className="text-xs text-gray-500">
                {summary.workedDays}日勤務済み / {summary.totalWorkDays}日
              </p>
            </div>
            <SemicircleProgress percent={summary.progressPercent} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">残り日数</CardTitle>
          <span className="text-gray-500">
            <CalendarDays size={16} />
          </span>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{summary.remainingDays}日</div>
          <p className="text-xs text-gray-500">
            {remainingRequired > 0 ? `必要時間 ${formatHM(remainingRequired)}` : "目標クリア済み"}
          </p>
          {summary.projectedTotal > 0 && (
            <p className="text-xs text-gray-400 mt-1">
              着地予想 {formatHM(summary.projectedTotal)}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">1日あたり平均</CardTitle>
          <span className="text-gray-500">
            <TrendingUp size={16} />
          </span>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold">
              {summary.workedDays > 0 ? formatHM(summary.avgWorkTime) : "-"}
            </span>
            {summary.workedDays > 0 && summary.avgWorkTime > DEFAULT_EXPECTED_HOURS && (
              <Badge variant="success">余裕あり</Badge>
            )}
          </div>
          <p className="text-xs text-gray-500">
            {summary.remainingDays > 0 && remainingRequired > 0
              ? `目標達成には ${formatHM(remainingRequired / summary.remainingDays)}/日`
              : ""}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">残業</CardTitle>
          <span className="text-gray-500">
            <AlertTriangle size={16} />
          </span>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-4">
            <div>
              <p className="text-xs text-gray-400">残業合計</p>
              <div className="text-2xl font-bold">{formatHM(summary.totalOvertime)}</div>
            </div>
            <div className="mb-1">
              {/* KOT の深夜残業列が空でも 22時以降の勤務を計上した値なので「深夜勤務」(issue #44) */}
              <p className="text-xs text-gray-400">深夜勤務</p>
              <div className="text-lg font-semibold text-gray-600">
                {formatHM(summary.totalNightOvertime)}
              </div>
            </div>
          </div>
          <div className="mt-1">{overtimeBadge}</div>
        </CardContent>
      </Card>
    </div>
  );
}
