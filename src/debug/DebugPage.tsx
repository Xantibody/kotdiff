import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Check, Copy, Play, Trash2 } from "lucide-react";
import type { ErrorCheckRunMessage } from "../application/types";
import { ERROR_CHECK_ALARM, KOT_ORIGINS } from "../infrastructure/chrome/constants";
import type { ActionPort } from "../infrastructure/chrome/ports/ActionPort";
import type { AlarmsPort } from "../infrastructure/chrome/ports/AlarmsPort";
import type {
  ErrorCheckLogEntry,
  ErrorCheckLogPort,
} from "../infrastructure/chrome/ports/ErrorCheckLogPort";
import type { ErrorCheckStoragePort } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import type { PermissionsPort } from "../infrastructure/chrome/ports/PermissionsPort";
import { maskTimecardUrl } from "../infrastructure/kot/TimecardUrl";

export interface DebugDeps {
  readonly storage: Pick<ErrorCheckStoragePort, "getErrorCheck">;
  readonly log: Pick<ErrorCheckLogPort, "read" | "clear" | "onChanged">;
  readonly alarms: Pick<AlarmsPort, "nextRun">;
  readonly permissions: Pick<PermissionsPort, "hasOrigins">;
  readonly action: Pick<ActionPort, "getBadgeText">;
  readonly messaging: Pick<MessagingPort, "sendMessage">;
  // Puts text on the clipboard, so a log line can be pasted into a report
  readonly copyText: (text: string) => Promise<void>;
}

// How long a copy button shows that it copied
const COPIED_MS = 1500;
const ALL_LINES = "all";

interface CheckState {
  readonly enabled: boolean;
  readonly timecardUrl: string | null;
  readonly nextRun: number | null;
  readonly granted: boolean;
  readonly badge: string;
}

async function readState(deps: DebugDeps): Promise<CheckState> {
  const [settings, nextRun, granted, badge] = await Promise.all([
    deps.storage.getErrorCheck(),
    deps.alarms.nextRun(ERROR_CHECK_ALARM),
    deps.permissions.hasOrigins(KOT_ORIGINS),
    deps.action.getBadgeText(),
  ]);
  return { ...settings, nextRun, granted, badge };
}

function formatTime(time: number | string): string {
  return new Date(time).toLocaleString("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function StateList({ state }: { readonly state: CheckState }): ReactElement {
  const rows: readonly (readonly [string, string])[] = [
    ["エラー勤務の通知", state.enabled ? "ON" : "OFF"],
    ["次の確認", state.nextRun === null ? "予定なし" : formatTime(state.nextRun)],
    ["KOT へのアクセス権限", state.granted ? "あり" : "なし"],
    ["アイコンのバッジ", state.badge === "" ? "（空）" : state.badge],
    [
      "タイムカードの URL",
      state.timecardUrl === null ? "まだ無い" : maskTimecardUrl(state.timecardUrl),
    ],
  ];
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-gray-500">{label}</dt>
          <dd className="break-all text-gray-800">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// One log line as plain text, as it is copied
function lineText(entry: ErrorCheckLogEntry): string {
  return `${formatTime(entry.at)}\t${entry.source}\t${entry.message}`;
}

function lineKey(entry: ErrorCheckLogEntry): string {
  return `${entry.at}${entry.source}${entry.message}`;
}

interface LogLinesProps {
  readonly entries: readonly ErrorCheckLogEntry[];
  // Key of the line whose text was just copied, or null
  readonly copied: string | null;
  readonly onCopy: (entry: ErrorCheckLogEntry) => void;
}

function LogLines({ entries, copied, onCopy }: LogLinesProps): ReactElement {
  if (entries.length === 0) {
    return <p className="px-4 py-6 text-sm text-gray-500">まだ何も記録されていません</p>;
  }
  return (
    <ol className="divide-y divide-gray-800 font-mono text-xs">
      {entries.toReversed().map((entry) => (
        <li key={lineKey(entry)} className="group flex items-start gap-3 px-4 py-1.5">
          <time className="shrink-0 text-gray-500" dateTime={entry.at}>
            {formatTime(entry.at)}
          </time>
          <span className="w-24 shrink-0 text-sky-300">{entry.source}</span>
          <span
            className={`break-all select-text ${entry.level === "error" ? "text-red-400" : "text-gray-100"}`}
          >
            {entry.message}
          </span>
          <button
            type="button"
            aria-label="この行をコピー"
            onClick={() => {
              onCopy(entry);
            }}
            className="ml-auto shrink-0 cursor-pointer text-gray-500 opacity-0 group-hover:opacity-100 hover:text-gray-200 focus:opacity-100"
          >
            {copied === lineKey(entry) ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}

// Shows what the error check sees and every step it took, so the user can tell why the
// badge shows what it shows. Updates as soon as the background writes to the log
export function DebugPage({ deps }: { readonly deps: DebugDeps }): ReactElement {
  const [state, setState] = useState<CheckState | null>(null);
  const [entries, setEntries] = useState<readonly ErrorCheckLogEntry[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (key: string, text: string): Promise<void> => {
    await deps.copyText(text);
    setCopied(key);
    setTimeout(() => {
      setCopied((current) => (current === key ? null : current));
    }, COPIED_MS);
  };

  useEffect(() => {
    const refresh = async (): Promise<void> => {
      setState(await readState(deps));
    };
    const load = async (): Promise<void> => {
      setEntries(await deps.log.read());
      await refresh();
    };
    void load();
    return deps.log.onChanged((next) => {
      setEntries(next);
      void refresh();
    });
  }, [deps]);

  const runNow = async (): Promise<void> => {
    const message: ErrorCheckRunMessage = { type: "kotdiff-error-check-run" };
    await deps.messaging.sendMessage(message);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <img src="icons/icon48.png" alt="" className="size-7" />
            <h1 className="text-2xl font-bold text-gray-800">KotDiff デバッグ</h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                runNow().catch(console.error);
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-600"
            >
              <Play size={14} aria-hidden="true" />
              今すぐ確かめる
            </button>
            <button
              type="button"
              onClick={() => {
                deps.log.clear().catch(console.error);
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            >
              <Trash2 size={14} aria-hidden="true" />
              ログを消す
            </button>
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={() => {
                const text = entries
                  .toReversed()
                  .map((entry) => lineText(entry))
                  .join("\n");
                copy(ALL_LINES, text).catch(console.error);
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-default disabled:opacity-50"
            >
              {copied === ALL_LINES ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              {copied === ALL_LINES ? "コピーしました" : "ログをコピー"}
            </button>
          </div>
        </header>
        <section className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-gray-500">今の状態</h2>
          {state === null ? (
            <p className="text-sm text-gray-400">読み込み中</p>
          ) : (
            <StateList state={state} />
          )}
        </section>
        <section className="overflow-hidden rounded-lg bg-gray-900 shadow-sm">
          <h2 className="border-b border-gray-700 px-4 py-2 text-sm font-semibold text-gray-300">
            ログ（新しい順）
          </h2>
          <LogLines
            entries={entries}
            copied={copied}
            onCopy={(entry) => {
              copy(lineKey(entry), lineText(entry)).catch(console.error);
            }}
          />
        </section>
      </div>
    </div>
  );
}
