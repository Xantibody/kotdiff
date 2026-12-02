import { describe, test, expect, vi, onTestFinished } from "vite-plus/test";
import { createDashboardButton, injectDashboardButton } from "./DashboardButtonRenderer";
import { KOTDIFF_MARKER_CLASS } from "./styles";
import type { StoragePort } from "../chrome/ports/StoragePort";
import type { MessagingPort } from "../chrome/ports/MessagingPort";

vi.setConfig({ testTimeout: 5000 });

function createMockStorage(): StoragePort {
  return {
    getDashboardData: vi.fn<StoragePort["getDashboardData"]>().mockResolvedValue(null),
    setDashboardData: vi.fn<StoragePort["setDashboardData"]>().mockResolvedValue(undefined),
  };
}

function createMockMessaging(): MessagingPort {
  return {
    onMessage: vi.fn<MessagingPort["onMessage"]>(),
    sendMessage: vi.fn<MessagingPort["sendMessage"]>().mockResolvedValue(undefined),
    getExtensionUrl: vi
      .fn<MessagingPort["getExtensionUrl"]>()
      .mockReturnValue("chrome-extension://id/dashboard.html"),
  };
}

function clearBodyAfterTest(): void {
  onTestFinished(() => {
    document.body.innerHTML = "";
  });
}

function createKotTable(): HTMLTableElement {
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");
  table.append(thead);
  table.append(tbody);
  return table;
}

function createKotRow(data: Readonly<Record<string, string>>): HTMLTableRowElement {
  const tr = document.createElement("tr");
  for (const [sortIndex, text] of Object.entries(data)) {
    const td = document.createElement("td");
    td.dataset.htSortIndex = sortIndex;
    td.textContent = text;
    tr.append(td);
  }
  return tr;
}

function createKotTableWithRows(
  rows: readonly Readonly<Record<string, string>>[],
): HTMLTableElement {
  const table = createKotTable();
  const tbody = table.querySelector("tbody");
  for (const row of rows) {
    tbody?.append(createKotRow(row));
  }
  return table;
}

describe("createDashboardButton", () => {
  test("returns a button element", () => {
    const table = createKotTable();
    const btn = createDashboardButton(table, createMockStorage(), createMockMessaging(), true);
    expect(btn.tagName).toBe("BUTTON");
  });

  test("button has dashboard label text", () => {
    const table = createKotTable();
    const btn = createDashboardButton(table, createMockStorage(), createMockMessaging(), true);
    expect(btn.textContent).toContain("ダッシュボード");
  });

  test("clicking button calls storage.setDashboardData and messaging.sendMessage", async () => {
    expect.hasAssertions();
    const table = createKotTable();
    const storage = createMockStorage();
    const messaging = createMockMessaging();
    const btn = createDashboardButton(table, storage, messaging, true);

    btn.click();
    // Allow async handlers to settle
    await Promise.resolve();
    await Promise.resolve();

    expect(storage.setDashboardData).toHaveBeenCalledTimes(1);
    expect(messaging.sendMessage).toHaveBeenCalledWith({ type: "kotdiff-open-dashboard" });
  });

  // Another month's timecard must not replace this month's dashboard data
  test("on another month's timecard, clicking only opens the dashboard", async () => {
    expect.hasAssertions();
    const storage = createMockStorage();
    const messaging = createMockMessaging();
    const btn = createDashboardButton(createKotTable(), storage, messaging, false);

    btn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(storage.setDashboardData).not.toHaveBeenCalled();
    expect(messaging.sendMessage).toHaveBeenCalledWith({ type: "kotdiff-open-dashboard" });
  });

  // #15 の回帰テスト: スケジュールあり・実績なしの行(未来の平日)でクラッシュしていた
  test("clicking button calls setDashboardData even when a row has schedule text and no actual work", async () => {
    expect.hasAssertions();
    const table = createKotTableWithRows([
      { WORK_DAY: "07/10", WORK_DAY_TYPE: "平日", SCHEDULE: "複数回休憩" },
    ]);
    const storage = createMockStorage();
    const messaging = createMockMessaging();
    const btn = createDashboardButton(table, storage, messaging, true);

    btn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(storage.setDashboardData).toHaveBeenCalledTimes(1);
    expect(messaging.sendMessage).toHaveBeenCalledWith({ type: "kotdiff-open-dashboard" });
  });

  // 自動保存が書いた基準外労働時間を、ボタンからの保存で null に戻さない (issue #44)
  test("clicking button saves the statutory overtime of the flex summary table", async () => {
    expect.hasAssertions();
    clearBodyAfterTest();
    document.body.innerHTML = `
      <table>
        <thead><tr><th>基準内労働時間</th><th>基準外労働時間</th></tr></thead>
        <tbody><tr><td>152.00</td><td>5.30</td></tr></tbody>
      </table>
    `;
    const storage = createMockStorage();
    const btn = createDashboardButton(createKotTable(), storage, createMockMessaging(), true);

    btn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(storage.setDashboardData).toHaveBeenCalledWith(
      expect.objectContaining({ statutoryOvertime: 5.5 }),
    );
  });
});

describe("injectDashboardButton", () => {
  test("does nothing when no banner element exists", () => {
    const table = createKotTable();
    // No banner in DOM
    expect(() => {
      injectDashboardButton(table, createMockStorage(), createMockMessaging(), true);
    }).not.toThrow();
  });

  test("appends button to banner when banner exists", () => {
    clearBodyAfterTest();
    const banner = document.createElement("div");
    banner.classList.add(KOTDIFF_MARKER_CLASS);
    document.body.append(banner);

    const table = createKotTable();
    injectDashboardButton(table, createMockStorage(), createMockMessaging(), true);

    const btn = banner.querySelector("button");
    expect(btn).not.toBeNull();
    expect(btn?.textContent).toContain("ダッシュボード");
  });
});
