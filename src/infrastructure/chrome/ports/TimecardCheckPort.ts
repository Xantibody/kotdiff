import type { TimecardCheck } from "../../../domain/value-objects/TimecardCheck";

// Fetches the timecard with the browser's KOT login and reads its error days.
// Rejects when the request itself fails (offline, permission removed)
export interface TimecardCheckPort {
  readonly check: (url: string, now: Date) => Promise<TimecardCheck>;
}
