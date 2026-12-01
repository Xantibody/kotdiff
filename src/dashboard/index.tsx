// iife ビルドでは CSS が JS に入り、読み込み時に <style> として差し込まれる
import "./styles.css";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(<App />);
}
