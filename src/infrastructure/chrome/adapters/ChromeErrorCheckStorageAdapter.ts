import { isTextList } from "../../../domain/value-objects/TimecardCheck";
import { ERROR_CHECK_KEY } from "../constants";
import type { ErrorCheckSettings, ErrorCheckStoragePort } from "../ports/ErrorCheckStoragePort";

const DEFAULT_SETTINGS: ErrorCheckSettings = { enabled: false, timecardUrl: null, errorWork: [] };

function toSettings(value: unknown): ErrorCheckSettings {
  if (typeof value !== "object" || value === null) {
    return DEFAULT_SETTINGS;
  }
  const enabled = "enabled" in value && value.enabled === true;
  const timecardUrl =
    "timecardUrl" in value && typeof value.timecardUrl === "string" ? value.timecardUrl : null;
  const errorWork =
    "errorWork" in value && isTextList(value.errorWork)
      ? value.errorWork
      : DEFAULT_SETTINGS.errorWork;
  return { enabled, timecardUrl, errorWork };
}

async function read(): Promise<ErrorCheckSettings> {
  const result = await chrome.storage.local.get(ERROR_CHECK_KEY);
  return toSettings(result[ERROR_CHECK_KEY]);
}

async function write(settings: ErrorCheckSettings): Promise<void> {
  await chrome.storage.local.set({ [ERROR_CHECK_KEY]: settings });
}

export const chromeErrorCheckStorageAdapter = {
  getErrorCheck: read,

  async setErrorCheckEnabled(enabled: boolean): Promise<void> {
    await write({ ...(await read()), enabled });
  },

  async setTimecardUrl(timecardUrl: string): Promise<void> {
    await write({ ...(await read()), timecardUrl });
  },

  async setErrorWork(errorWork: readonly string[]): Promise<void> {
    await write({ ...(await read()), errorWork });
  },
} satisfies ErrorCheckStoragePort;
