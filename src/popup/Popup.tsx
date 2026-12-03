import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { CalendarClock, LayoutDashboard, SquareTerminal } from "lucide-react";
import type { BannerData } from "../application/BannerInfo";
import { buildPopupBannerData } from "../application/PopupInfo";
import type { ErrorCheckSwitchMessage, KotdiffMessage } from "../application/types";
import { KOT_ORIGINS } from "../infrastructure/chrome/constants";
import type {
  ErrorCheckLogEntry,
  ErrorCheckLogPort,
} from "../infrastructure/chrome/ports/ErrorCheckLogPort";
import type { ErrorCheckStoragePort } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import type { PermissionsPort } from "../infrastructure/chrome/ports/PermissionsPort";
import type { TabsPort } from "../infrastructure/chrome/ports/TabsPort";
import { formatDiff, formatHM, isDiffNegative } from "../domain/value-objects/WorkDuration";
import type { DashboardData } from "../types";
import { Switch } from "./Switch";

export interface PopupDeps {
  readonly storage: Pick<ErrorCheckStoragePort, "getErrorCheck">;
  readonly log: Pick<ErrorCheckLogPort, "read" | "onChanged">;
  readonly permissions: Pick<PermissionsPort, "requestOrigins">;
  readonly messaging: Pick<MessagingPort, "sendMessage" | "getExtensionUrl">;
  readonly tabs: Pick<TabsPort, "openTab">;
  // The month the KOT page or the 15-minute check saved last
  readonly month: {
    readonly read: () => Promise<DashboardData | null>;
    readonly onChanged: (handler: (data: DashboardData) => void) => () => void;
  };
  readonly now: () => Date;
  readonly close: () => void;
}

const ERROR_CHECK_LABEL = "error-check-label";

// The log itself is English and lives on the debug page; the popup only says when the last
// check ran and whether it failed
function LastEntry({ entry }: { readonly entry: ErrorCheckLogEntry }): ReactElement {
  const time = new Date(entry.at).toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (entry.level === "error") {
    return (
      <p className="mt-1 text-xs text-red-600">
        最終確認 {time}：確認できませんでした。詳しくはデバッグ画面を見てください
      </p>
    );
  }
  return <p className="mt-1 text-xs text-gray-500">最終確認 {time}</p>;
}

// Whether the savings reach ±0 if the user leaves at the target, or how much leaving now adds
function ClockOut({
  target,
}: {
  readonly target: NonNullable<BannerData["clockOutTarget"]>;
}): ReactElement {
  if (target.remainingHours > 0) {
    return (
      <p className="text-sm">
        あと {formatHM(target.remainingHours)} で貯金±0（退勤目安 {target.targetLabel}）
      </p>
    );
  }
  return <p className="text-sm">今退勤すると貯金 {formatDiff(-target.remainingHours)}</p>;
}

// The time saved, worked out again from the saved month as of now, and while a shift is open
// when to leave. When it was saved is shown, since a shift ended after that still counts as open
function TimeSaved({
  month,
  now,
}: {
  readonly month: DashboardData | null;
  readonly now: Date;
}): ReactElement {
  if (month === null) {
    return (
      <p className="text-xs text-gray-500">
        KOT のタイムカードを一度開くと、時間貯金と退勤目安を表示します
      </p>
    );
  }
  const { cumulativeDiff, clockOutTarget } = buildPopupBannerData(month, now);
  const savedAt = new Date(month.generatedAt).toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Tokyo",
  });
  return (
    <>
      <p
        className={`text-3xl font-bold ${isDiffNegative(cumulativeDiff) ? "text-red-600" : "text-green-600"}`}
      >
        {formatDiff(cumulativeDiff)}
      </p>
      {clockOutTarget !== null && clockOutTarget !== undefined && (
        <ClockOut target={clockOutTarget} />
      )}
      <p className="mt-2 text-xs text-gray-400">{savedAt} 時点の KOT のデータ</p>
    </>
  );
}

// The days the last check found, in the banner's wording, so the user knows which to fix
// without opening KOT
function ErrorWorkList({ days }: { readonly days: readonly string[] }): ReactElement {
  return (
    <section className="border-t border-gray-100 px-4 py-3">
      <h2 className="mb-1 text-xs font-semibold text-red-600">エラー勤務 {days.length}日</h2>
      <ul className="space-y-0.5 text-xs text-gray-700">
        {days.map((day) => (
          <li key={day}>{day}</li>
        ))}
      </ul>
    </section>
  );
}

export function Popup({ deps }: { readonly deps: PopupDeps }): ReactElement {
  // null until the saved setting is read, so the switch does not flip after opening
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [last, setLast] = useState<ErrorCheckLogEntry | undefined>(undefined);
  const [errorWork, setErrorWork] = useState<readonly string[]>([]);
  const [timecardUrl, setTimecardUrl] = useState<string | null>(null);
  const [month, setMonth] = useState<DashboardData | null>(null);

  useEffect(() => {
    const load = async (): Promise<void> => {
      setMonth(await deps.month.read());
    };
    void load();
    return deps.month.onChanged(setMonth);
  }, [deps]);

  useEffect(() => {
    const load = async (): Promise<void> => {
      const [settings, entries] = await Promise.all([
        deps.storage.getErrorCheck(),
        deps.log.read(),
      ]);
      setEnabled(settings.enabled);
      setErrorWork(settings.errorWork);
      setTimecardUrl(settings.timecardUrl);
      setLast(entries.at(-1));
    };
    void load();
    const reloadErrorWork = async (): Promise<void> => {
      const settings = await deps.storage.getErrorCheck();
      setErrorWork(settings.errorWork);
    };
    // Turning the check on runs one check; its result arrives while the popup is open. Each
    // check ends with a log line, written after the error days were saved
    return deps.log.onChanged((entries) => {
      setLast(entries.at(-1));
      void reloadErrorWork();
    });
  }, [deps]);

  const switchErrorCheck = async (next: boolean): Promise<void> => {
    // AIDEV-NOTE: the browser accepts a permission request only during the click, so
    // nothing may be awaited before it
    if (next && !(await deps.permissions.requestOrigins(KOT_ORIGINS))) {
      return;
    }
    setEnabled(next);
    const message: ErrorCheckSwitchMessage = { type: "kotdiff-error-check-switch", enabled: next };
    await deps.messaging.sendMessage(message);
  };

  const openDashboard = async (): Promise<void> => {
    const message: KotdiffMessage = { type: "kotdiff-open-dashboard" };
    try {
      await deps.messaging.sendMessage(message);
    } catch (error) {
      console.error("[kotdiff] could not open the dashboard", error);
    }
    deps.close();
  };

  // Opens the URL saved from the timecard the user last opened. Once the session has
  // expired KOT shows its login page there, on the user's own server
  const openTimecard = async (url: string): Promise<void> => {
    await deps.tabs.openTab(url);
    deps.close();
  };

  const openDebug = async (): Promise<void> => {
    await deps.tabs.openTab(deps.messaging.getExtensionUrl("debug.html"));
    deps.close();
  };

  const footerButton =
    "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-gray-50";

  return (
    <div className="w-80 bg-white text-gray-800">
      <header className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <img src="icons/icon48.png" alt="" className="size-6" />
        <h1 className="text-base font-bold">KotDiff</h1>
      </header>
      <section className="border-b border-gray-100 px-4 py-3">
        <h2 className="mb-1 text-xs font-semibold text-gray-400">時間貯金</h2>
        <TimeSaved month={month} now={deps.now()} />
      </section>
      <section className="px-4 py-3">
        <h2 className="mb-2 text-xs font-semibold text-gray-400">通知</h2>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p id={ERROR_CHECK_LABEL} className="text-sm font-medium">
              エラー勤務を通知する
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              15 分ごとに KOT のタイムカードを確認し、エラー勤務の日数をアイコンに表示します。KOT
              にログインしている間だけ確認できます。
            </p>
            {last !== undefined && <LastEntry entry={last} />}
          </div>
          <Switch
            checked={enabled === true}
            disabled={enabled === null}
            labelledBy={ERROR_CHECK_LABEL}
            onChange={(next) => {
              switchErrorCheck(next).catch(console.error);
            }}
          />
        </div>
      </section>
      {errorWork.length > 0 && <ErrorWorkList days={errorWork} />}
      <footer className="border-t border-gray-100 p-2">
        {timecardUrl !== null && (
          <button
            type="button"
            onClick={() => {
              openTimecard(timecardUrl).catch(console.error);
            }}
            className={footerButton}
          >
            <span className="text-gray-500">
              <CalendarClock size={16} aria-hidden="true" />
            </span>
            KOT のタイムカードを開く
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            openDashboard().catch(console.error);
          }}
          className={footerButton}
        >
          <span className="text-gray-500">
            <LayoutDashboard size={16} aria-hidden="true" />
          </span>
          ダッシュボードを開く
        </button>
        <button
          type="button"
          onClick={() => {
            openDebug().catch(console.error);
          }}
          className={footerButton}
        >
          <span className="text-gray-500">
            <SquareTerminal size={16} aria-hidden="true" />
          </span>
          デバッグ
        </button>
      </footer>
    </div>
  );
}
