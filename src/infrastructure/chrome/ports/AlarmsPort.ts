export interface AlarmsPort {
  // Creates the alarm only when it does not exist, so waking the background does not
  // push the next run back
  readonly ensure: (name: string, periodInMinutes: number) => Promise<void>;
  readonly clear: (name: string) => Promise<void>;
  readonly onAlarm: (handler: (name: string) => void) => void;
}
