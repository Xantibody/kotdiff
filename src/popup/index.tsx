// iife ビルドでは CSS が JS に入り、読み込み時に <style> として差し込まれる
import "./styles.css";
import { createRoot } from "react-dom/client";
import { chromeErrorCheckStorageAdapter } from "../infrastructure/chrome/adapters/ChromeErrorCheckStorageAdapter";
import { chromeMessagingAdapter } from "../infrastructure/chrome/adapters/ChromeMessagingAdapter";
import { chromePermissionsAdapter } from "../infrastructure/chrome/adapters/ChromePermissionsAdapter";
import { Popup } from "./Popup";

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(
    <Popup
      deps={{
        storage: chromeErrorCheckStorageAdapter,
        permissions: chromePermissionsAdapter,
        messaging: chromeMessagingAdapter,
        close: () => {
          window.close();
        },
      }}
    />,
  );
}
