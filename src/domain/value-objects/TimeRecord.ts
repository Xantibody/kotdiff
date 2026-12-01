export type DecimalHours = number & { readonly __brand: "DecimalHours" };

export function asDecimalHours(n: number): DecimalHours {
  return n as DecimalHours;
}

export function parseWorkTime(text: string): number | null {
  const groups = /^(?<hours>\d+)\.(?<minutes>\d{2})$/u.exec(text.trim())?.groups;
  if (!groups) {
    return null;
  }
  const hours = Number(groups.hours);
  const minutes = Number(groups.minutes);
  if (minutes >= 60) {
    return null;
  }
  return hours + minutes / 60;
}

export function parseTimeRecord(text: string): number | null {
  const groups = /^(?<hours>\d+):(?<minutes>\d{2})$/u.exec(text.trim())?.groups;
  if (!groups) {
    return null;
  }
  const hours = Number(groups.hours);
  const minutes = Number(groups.minutes);
  if (minutes >= 60) {
    return null;
  }
  return hours + minutes / 60;
}

export function nowAsDecimalHours(date: Date = new Date()): DecimalHours {
  const jstMs = date.getTime() + 9 * 60 * 60 * 1000;
  const jstDate = new Date(jstMs);
  return asDecimalHours(
    jstDate.getUTCHours() + jstDate.getUTCMinutes() / 60 + jstDate.getUTCSeconds() / 3600,
  );
}
