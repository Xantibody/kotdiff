import type { ReactElement } from "react";
import { OVERTIME_LIMIT } from "../../../domain/constants";
import { formatHM } from "../../../domain/value-objects/WorkDuration";
import { describeArc } from "../../lib/chart-calculations";

interface OvertimeGaugeProps {
  readonly totalOvertime: number;
}

const SIZE = 240;
const STROKE = 20;
const RADIUS = (SIZE - STROKE) / 2;
const CX = SIZE / 2;
const CY = SIZE / 2;

// 225°→495° の270°弧(左下→右下、開口部が真下。0°=真上・時計回り)
const START_ANGLE = 225;
const END_ANGLE = 495;
const ARC_DEGREES = END_ANGLE - START_ANGLE;

// 描画上の最下点: 225°/495° の弧の端点 + ストローク幅の半分
const HEIGHT = Math.ceil(CY + RADIUS * Math.SQRT1_2 + STROKE / 2);

export function OvertimeGauge({ totalOvertime }: OvertimeGaugeProps): ReactElement {
  const percent = Math.min((totalOvertime / OVERTIME_LIMIT) * 100, 120);
  const progressAngle = START_ANGLE + (ARC_DEGREES * Math.min(percent, 100)) / 100;
  const remaining = Math.max(0, OVERTIME_LIMIT - totalOvertime);

  let color: string;
  if (percent >= 80) {
    color = "#dc2626";
  } else if (percent >= 60) {
    color = "#f59e0b";
  } else {
    color = "#16a34a";
  }

  // Zone arcs
  const zone60End = START_ANGLE + ARC_DEGREES * 0.6;
  const zone80End = START_ANGLE + ARC_DEGREES * 0.8;

  return (
    <div className="flex flex-col items-center py-4">
      <svg width={SIZE} height={HEIGHT} viewBox={`0 0 ${SIZE} ${HEIGHT}`}>
        {/* Background zone arcs */}
        <path
          d={describeArc(CX, CY, RADIUS, START_ANGLE, zone60End)}
          fill="none"
          stroke="#dcfce7"
          strokeWidth={STROKE}
          strokeLinecap="butt"
        />
        <path
          d={describeArc(CX, CY, RADIUS, zone60End, zone80End)}
          fill="none"
          stroke="#fef9c3"
          strokeWidth={STROKE}
          strokeLinecap="butt"
        />
        <path
          d={describeArc(CX, CY, RADIUS, zone80End, END_ANGLE)}
          fill="none"
          stroke="#fee2e2"
          strokeWidth={STROKE}
          strokeLinecap="butt"
        />
        {/* Progress arc */}
        {percent > 0 &&
          (() => {
            const arcLen = (Math.min(percent, 100) / 100) * ARC_DEGREES * (Math.PI / 180) * RADIUS;
            return (
              <path
                d={describeArc(CX, CY, RADIUS, START_ANGLE, progressAngle)}
                fill="none"
                stroke={color}
                strokeWidth={STROKE}
                strokeLinecap="round"
                className="chart-gauge"
                style={{ "--arc-length": arcLen }}
              />
            );
          })()}
        {/* Center text */}
        <text x={CX} y={CY - 8} textAnchor="middle" fontSize="28" fontWeight="bold" fill={color}>
          {formatHM(totalOvertime)}
        </text>
        <text x={CX} y={CY + 16} textAnchor="middle" fontSize="14" fill="#6b7280">
          / {OVERTIME_LIMIT}h
        </text>
      </svg>
      <p className="text-sm text-gray-500 mt-2">
        {remaining > 0 ? `残り ${formatHM(remaining)}` : "上限超過"}
      </p>
    </div>
  );
}
