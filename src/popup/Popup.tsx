import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { LayoutDashboard } from "lucide-react";
import type { ErrorCheckSwitchMessage, KotdiffMessage } from "../application/types";
import { KOT_ORIGINS } from "../infrastructure/chrome/constants";
import type { ErrorCheckStoragePort } from "../infrastructure/chrome/ports/ErrorCheckStoragePort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import type { PermissionsPort } from "../infrastructure/chrome/ports/PermissionsPort";
import { Switch } from "./Switch";

export interface PopupDeps {
  readonly storage: Pick<ErrorCheckStoragePort, "getErrorCheck">;
  readonly permissions: PermissionsPort;
  readonly messaging: Pick<MessagingPort, "sendMessage">;
  readonly close: () => void;
}

const ERROR_CHECK_LABEL = "error-check-label";

export function Popup({ deps }: { readonly deps: PopupDeps }): ReactElement {
  // null until the saved setting is read, so the switch does not flip after opening
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    const load = async (): Promise<void> => {
      const settings = await deps.storage.getErrorCheck();
      setEnabled(settings.enabled);
    };
    void load();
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

  return (
    <div className="w-80 bg-white text-gray-800">
      <header className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <img src="icons/icon48.png" alt="" className="size-6" />
        <h1 className="text-base font-bold">KotDiff</h1>
      </header>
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
      <footer className="border-t border-gray-100 p-2">
        <button
          type="button"
          onClick={() => {
            openDashboard().catch(console.error);
          }}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-gray-50"
        >
          <span className="text-gray-500">
            <LayoutDashboard size={16} aria-hidden="true" />
          </span>
          ダッシュボードを開く
        </button>
      </footer>
    </div>
  );
}
