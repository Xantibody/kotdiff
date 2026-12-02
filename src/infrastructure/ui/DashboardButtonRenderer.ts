import type { StoragePort } from "../chrome/ports/StoragePort";
import type { MessagingPort } from "../chrome/ports/MessagingPort";
import { parseKotTable } from "../kot/KotTableParser";
import { rawRowsToWorkDays } from "../kot/WorkDayMapper";
import { toStorageData } from "../../application/DashboardMapper";
import { scrapeLeaveBalances } from "../kot/LeaveBalanceScraper";
import { scrapeStatutoryOvertime } from "../kot/StatutoryOvertimeScraper";
import { KOTDIFF_MARKER_CLASS } from "./styles";

export function createDashboardButton(
  table: HTMLTableElement,
  storage: StoragePort,
  messaging: MessagingPort,
  // false on another month's timecard, which must not replace this month's data
  savesPage: boolean,
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.textContent = "📊 ダッシュボード";
  btn.style.cssText =
    "margin-top: 8px; padding: 4px 12px; border: 1px solid #7986cb; border-radius: 4px; background: #fff; color: #333; cursor: pointer; font-size: 13px;";
  async function savePage(): Promise<void> {
    const tbody = table.querySelector("tbody");
    if (!tbody) {
      return;
    }
    const rawRows = parseKotTable(tbody);
    const workDays = rawRowsToWorkDays(rawRows, new Date());
    const leaveBalances = scrapeLeaveBalances(document);
    const dashboardData = toStorageData(
      workDays,
      leaveBalances,
      new Date().toISOString(),
      scrapeStatutoryOvertime(document),
    );
    await storage.setDashboardData(dashboardData);
  }
  async function handleClick(): Promise<void> {
    try {
      if (savesPage) {
        await savePage();
      }
      await messaging.sendMessage({ type: "kotdiff-open-dashboard" });
    } catch (error) {
      console.error(error);
    }
  }
  btn.addEventListener("click", () => {
    void handleClick();
  });
  return btn;
}

export function injectDashboardButton(
  table: HTMLTableElement,
  storage: StoragePort,
  messaging: MessagingPort,
  savesPage: boolean,
): void {
  const banner = document.querySelector<HTMLElement>(`div.${KOTDIFF_MARKER_CLASS}`);
  if (!banner) {
    return;
  }
  banner.append(createDashboardButton(table, storage, messaging, savesPage));
}
