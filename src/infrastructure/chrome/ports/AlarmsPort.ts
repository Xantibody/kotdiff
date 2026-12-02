export interface AlarmsPort {
  // Creates the alarm only when it does not exist, so waking the background does not
  // push the next run back
  readonly ensure: (name: string, periodInMinutes: number) => Promise<void>;
  readonly clear: (name: string) => Promise<void>;
  // Epoch milliseconds of the next run, or null when the alarm does not exist
  readonly nextRun: (name: string) => Promise<number | null>;
  readonly onAlarm: (handler: (name: string) => void) => void;
}
