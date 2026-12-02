export interface LeaveBalance {
  readonly label: string;
  readonly used: number;
  readonly remaining: number | null;
}

export function createLeaveBalance(
  label: string,
  used: number,
  remaining: number | null,
): LeaveBalance {
  if (used < 0) {
    throw new Error(`LeaveBalance: used (${used}) must be >= 0`);
  }
  if (remaining !== null && remaining < 0) {
    throw new Error(`LeaveBalance: remaining (${remaining}) must be >= 0`);
  }
  return { label, used, remaining };
}

export function parseLeaveBalanceText(text: string): { used: number; remaining: number | null } {
  const normalized = text.replaceAll(/\s+/gu, " ").trim();

  const remainingDays = /残\s*(?<days>[\d.]+)/u.exec(normalized)?.groups?.days;
  const remaining = remainingDays === undefined ? null : Number(remainingDays);

  const usedDays = /^(?<days>[\d.]+)/u.exec(normalized)?.groups?.days;
  const used = usedDays === undefined ? 0 : Number(usedDays);

  return { used, remaining };
}
