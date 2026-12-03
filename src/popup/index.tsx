// iife ビルドでは CSS が JS に入り、読み込み時に <style> として差し込まれる
import "./styles.css";
import { createRoot } from "react-dom/client";
import { chromeErrorCheckLogAdapter } from "../infrastructure/chrome/adapters/ChromeErrorCheckLogAdapter";
import { chromeErrorCheckStorageAdapter } from "../infrastructure/chrome/adapters/ChromeErrorCheckStorageAdapter";
import { chromeTabsAdapter } from "../infrastructure/chrome/adapters/ChromeTabsAdapter";
import { chromeMessagingAdapter } from "../infrastructure/chrome/adapters/ChromeMessagingAdapter";
import { chromePermissionsAdapter } from "../infrastructure/chrome/adapters/ChromePermissionsAdapter";
import {
  chromeStorageAdapter,
  onDashboardDataChanged,
} from "../infrastructure/chrome/adapters/ChromeStorageAdapter";
import { Popup } from "./Popup";

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(
    <Popup
      deps={{
        storage: chromeErrorCheckStorageAdapter,
        log: chromeErrorCheckLogAdapter,
        permissions: chromePermissionsAdapter,
        messaging: chromeMessagingAdapter,
        tabs: chromeTabsAdapter,
        month: {
          read: async () => {
            const data = await chromeStorageAdapter.getDashboardData();
            return data;
          },
          onChanged: onDashboardDataChanged,
        },
        now: () => new Date(),
        close: () => {
          window.close();
        },
      }}
    />,
  );
}
