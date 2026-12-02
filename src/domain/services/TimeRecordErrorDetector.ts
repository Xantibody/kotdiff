import type { DecimalHours } from "../value-objects/TimeRecord";

// 1 日の打刻。KOT は出勤・退勤・休憩開始・休憩終了をそれぞれ何度でも打てる
export interface DayTimeRecords {
  readonly clockIns: readonly DecimalHours[];
  readonly clockOuts: readonly DecimalHours[];
  readonly breakStarts: readonly DecimalHours[];
  readonly breakEnds: readonly DecimalHours[];
}

export type TimeRecordErrorKind =
  | "no-records"
  | "missing-clock-out"
  | "missing-clock-in"
  | "duplicate-clock-in"
  | "missing-break-end"
  | "missing-break-start"
  | "duplicate-break-start"
  | "break-outside-work";

export interface TimeRecordError {
  readonly kind: TimeRecordErrorKind;
  // 原因になった打刻の時刻 (打刻のままの値)。打刻が無いときは null
  readonly time: DecimalHours | null;
}

type PunchType = "clockIn" | "breakStart" | "breakEnd" | "clockOut";

interface Punch {
  readonly type: PunchType;
  readonly time: DecimalHours;
  // 日付を越えた打刻を +24 した、並べ替え用の時刻
  readonly at: number;
}

// 同じ時刻に打った打刻は、1 日の流れの順に並べる
const PUNCH_ORDER: Readonly<Record<PunchType, number>> = {
  clockIn: 0,
  breakStart: 1,
  breakEnd: 2,
  clockOut: 3,
};

// 打刻のセルは時刻だけで日付を持たない。最初の出勤より前の時刻は、日付を越えた翌日の打刻とみなす
function toTimeline(records: DayTimeRecords): Punch[] {
  const origin = records.clockIns.length > 0 ? Math.min(...records.clockIns) : 0;
  const punchesOf = (type: PunchType, times: readonly DecimalHours[]): Punch[] =>
    times.map((time) => ({ type, time, at: time < origin ? time + 24 : time }));
  return [
    ...punchesOf("clockIn", records.clockIns),
    ...punchesOf("breakStart", records.breakStarts),
    ...punchesOf("breakEnd", records.breakEnds),
    ...punchesOf("clockOut", records.clockOuts),
  ].toSorted(
    (a: Readonly<Punch>, b: Readonly<Punch>) =>
      a.at - b.at || PUNCH_ORDER[a.type] - PUNCH_ORDER[b.type],
  );
}

interface Off {
  readonly kind: "off";
  // 勤務時間外に休憩開始を打った。その休憩終了は重ねて報告しない
  readonly strayBreak: boolean;
}

interface Working {
  readonly kind: "working";
  readonly since: DecimalHours;
}

interface OnBreak {
  readonly kind: "onBreak";
  readonly since: DecimalHours;
  readonly breakSince: DecimalHours;
}

type State = Off | Working | OnBreak;

interface Step {
  readonly state: State;
  readonly errors: readonly TimeRecordError[];
}

const OFF: Off = { kind: "off", strayBreak: false };

function stepOff(state: Off, { type, time }: Punch): Step {
  if (type === "clockIn") {
    return { state: { kind: "working", since: time }, errors: [] };
  }
  if (type === "clockOut") {
    return { state: OFF, errors: [{ kind: "missing-clock-in", time }] };
  }
  if (type === "breakStart") {
    return {
      state: { kind: "off", strayBreak: true },
      errors: [{ kind: "break-outside-work", time }],
    };
  }
  return { state: OFF, errors: state.strayBreak ? [] : [{ kind: "missing-break-start", time }] };
}

function stepWorking(state: Working, { type, time }: Punch): Step {
  if (type === "clockIn") {
    return {
      state: { kind: "working", since: time },
      errors: [{ kind: "duplicate-clock-in", time }],
    };
  }
  if (type === "breakStart") {
    return { state: { kind: "onBreak", since: state.since, breakSince: time }, errors: [] };
  }
  if (type === "breakEnd") {
    return { state, errors: [{ kind: "missing-break-start", time }] };
  }
  return { state: OFF, errors: [] };
}

function stepOnBreak(state: OnBreak, { type, time }: Punch): Step {
  if (type === "breakEnd") {
    return { state: { kind: "working", since: state.since }, errors: [] };
  }
  if (type === "breakStart") {
    return {
      state: { ...state, breakSince: time },
      errors: [{ kind: "duplicate-break-start", time }],
    };
  }
  if (type === "clockOut") {
    return { state: OFF, errors: [{ kind: "missing-break-end", time: state.breakSince }] };
  }
  return {
    state: { kind: "working", since: time },
    errors: [{ kind: "duplicate-clock-in", time }],
  };
}

// 勤務外 → 出勤 → 勤務中 ⇄ 休憩中 → 退勤 → 勤務外 の順から外れた打刻をエラーにする
function step(state: State, punch: Punch): Step {
  if (state.kind === "off") {
    return stepOff(state, punch);
  }
  if (state.kind === "working") {
    return stepWorking(state, punch);
  }
  return stepOnBreak(state, punch);
}

function errorsAtEndOfDay(state: State): TimeRecordError[] {
  if (state.kind === "working") {
    return [{ kind: "missing-clock-out", time: state.since }];
  }
  if (state.kind === "onBreak") {
    return [
      { kind: "missing-break-end", time: state.breakSince },
      { kind: "missing-clock-out", time: state.since },
    ];
  }
  return [];
}

// 打刻の並びから、重複した打刻と足りない打刻を見つける
export function detectTimeRecordErrors(records: DayTimeRecords): TimeRecordError[] {
  const timeline = toTimeline(records);
  if (timeline.length === 0) {
    return [{ kind: "no-records", time: null }];
  }
  let state: State = OFF;
  const errors: TimeRecordError[] = [];
  for (const punch of timeline) {
    const { state: next, errors: found } = step(state, punch);
    state = next;
    errors.push(...found);
  }
  return [...errors, ...errorsAtEndOfDay(state)];
}
