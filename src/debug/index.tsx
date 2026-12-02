// iife ビルドでは CSS が JS に入り、読み込み時に <style> として差し込まれる
import "./styles.css";
import { createRoot } from "react-dom/client";
import { chromeActionAdapter } from "../infrastructure/chrome/adapters/ChromeActionAdapter";
import { chromeAlarmsAdapter } from "../infrastructure/chrome/adapters/ChromeAlarmsAdapter";
import { chromeErrorCheckLogAdapter } from "../infrastructure/chrome/adapters/ChromeErrorCheckLogAdapter";
import { chromeErrorCheckStorageAdapter } from "../infrastructure/chrome/adapters/ChromeErrorCheckStorageAdapter";
import { chromeMessagingAdapter } from "../infrastructure/chrome/adapters/ChromeMessagingAdapter";
import { chromePermissionsAdapter } from "../infrastructure/chrome/adapters/ChromePermissionsAdapter";
import { DebugPage } from "./DebugPage";

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(
    <DebugPage
      deps={{
        storage: chromeErrorCheckStorageAdapter,
        log: chromeErrorCheckLogAdapter,
        alarms: chromeAlarmsAdapter,
        permissions: chromePermissionsAdapter,
        action: chromeActionAdapter,
        messaging: chromeMessagingAdapter,
        copyText: async (text) => {
          await navigator.clipboard.writeText(text);
        },
      }}
    />,
  );
}
