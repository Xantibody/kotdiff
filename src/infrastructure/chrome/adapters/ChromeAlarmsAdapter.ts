import type { AlarmsPort } from "../ports/AlarmsPort";

export const chromeAlarmsAdapter = {
  async ensure(name: string, periodInMinutes: number): Promise<void> {
    const existing = await chrome.alarms.get(name);
    if (existing === undefined) {
      await chrome.alarms.create(name, { periodInMinutes });
    }
  },

  async clear(name: string): Promise<void> {
    await chrome.alarms.clear(name);
  },

  async nextRun(name: string): Promise<number | null> {
    const alarm = await chrome.alarms.get(name);
    return alarm?.scheduledTime ?? null;
  },

  onAlarm(handler: (name: string) => void): void {
    chrome.alarms.onAlarm.addListener((alarm: Readonly<chrome.alarms.Alarm>) => {
      handler(alarm.name);
    });
  },
} satisfies AlarmsPort;
