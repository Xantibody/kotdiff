import { ERROR_CHECK_LOG_KEY } from "../constants";
import type { ErrorCheckLogEntry, ErrorCheckLogPort } from "../ports/ErrorCheckLogPort";

const MAX_ENTRIES = 100;

function isEntry(value: unknown): value is ErrorCheckLogEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    "at" in value &&
    typeof value.at === "string" &&
    "level" in value &&
    (value.level === "info" || value.level === "error") &&
    "source" in value &&
    typeof value.source === "string" &&
    "message" in value &&
    typeof value.message === "string"
  );
}

function toEntries(value: unknown): readonly ErrorCheckLogEntry[] {
  return Array.isArray(value) ? value.filter((item) => isEntry(item)) : [];
}

async function read(): Promise<readonly ErrorCheckLogEntry[]> {
  const result = await chrome.storage.local.get(ERROR_CHECK_LOG_KEY);
  return toEntries(result[ERROR_CHECK_LOG_KEY]);
}

export const chromeErrorCheckLogAdapter = {
  read,

  async append(entry: ErrorCheckLogEntry): Promise<void> {
    const entries = [...(await read()), entry].slice(-MAX_ENTRIES);
    await chrome.storage.local.set({ [ERROR_CHECK_LOG_KEY]: entries });
  },

  async clear(): Promise<void> {
    await chrome.storage.local.remove(ERROR_CHECK_LOG_KEY);
  },

  onChanged(handler: (entries: readonly ErrorCheckLogEntry[]) => void): () => void {
    const listener = (
      changes: Readonly<Record<string, chrome.storage.StorageChange>>,
      areaName: string,
    ): void => {
      const change = changes[ERROR_CHECK_LOG_KEY];
      if (areaName === "local" && change !== undefined) {
        handler(toEntries(change.newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  },
} satisfies ErrorCheckLogPort;
