export interface ErrorCheckSettings {
  // Whether the background checks the timecard every 15 minutes
  readonly enabled: boolean;
  // This month's timecard URL from the last KOT page the user opened. It holds the
  // login session, so it stops working when the session expires
  readonly timecardUrl: string | null;
  // The error days the last check found, one line each, for the popup to list
  readonly errorWork: readonly string[];
}

export interface ErrorCheckStoragePort {
  readonly getErrorCheck: () => Promise<ErrorCheckSettings>;
  readonly setErrorCheckEnabled: (enabled: boolean) => Promise<void>;
  readonly setTimecardUrl: (url: string) => Promise<void>;
  readonly setErrorWork: (errorWork: readonly string[]) => Promise<void>;
}
