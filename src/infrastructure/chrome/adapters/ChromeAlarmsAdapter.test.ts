import { describe, expect, test, vi } from "vite-plus/test";
import { chromeAlarmsAdapter } from "./ChromeAlarmsAdapter";

vi.setConfig({ testTimeout: 5000 });

const mockGet = vi.fn<(name: string) => Promise<chrome.alarms.Alarm | undefined>>();
const mockCreate =
  vi.fn<(name: string, info: Readonly<chrome.alarms.AlarmCreateInfo>) => Promise<void>>();
vi.stubGlobal("chrome", { alarms: { get: mockGet, create: mockCreate } });

describe("ChromeAlarmsAdapter", () => {
  test("ensure creates the alarm when it does not exist", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue(undefined);
    await chromeAlarmsAdapter.ensure("check", 15);
    expect(mockCreate).toHaveBeenCalledWith("check", { periodInMinutes: 15 });
  });

  // Recreating it on every wake of the background would push the next run back each time
  test("ensure leaves an existing alarm alone", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ name: "check", scheduledTime: 0, periodInMinutes: 15 });
    await chromeAlarmsAdapter.ensure("check", 15);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test("nextRun gives the time the alarm fires next", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue({ name: "check", scheduledTime: 1000, periodInMinutes: 15 });
    await expect(chromeAlarmsAdapter.nextRun("check")).resolves.toBe(1000);
  });

  test("nextRun gives null when the alarm does not exist", async () => {
    expect.hasAssertions();
    mockGet.mockResolvedValue(undefined);
    await expect(chromeAlarmsAdapter.nextRun("check")).resolves.toBeNull();
  });
});
