// One line of what the error check did, kept so the user can see why the badge shows what it shows
export interface ErrorCheckLogEntry {
  // ISO 8601 time the entry was written
  readonly at: string;
  readonly level: "info" | "error";
  // What started it: the alarm, the popup, the debug page, a KOT page
  readonly source: string;
  readonly message: string;
}

export interface ErrorCheckLogPort {
  // Keeps only the newest entries, so the log does not grow without end
  readonly append: (entry: ErrorCheckLogEntry) => Promise<void>;
  // Oldest first
  readonly read: () => Promise<readonly ErrorCheckLogEntry[]>;
  readonly clear: () => Promise<void>;
  // Calls the handler with the whole log after each change. Returns a function that stops it
  readonly onChanged: (handler: (entries: readonly ErrorCheckLogEntry[]) => void) => () => void;
}
