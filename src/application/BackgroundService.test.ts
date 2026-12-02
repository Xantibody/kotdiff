import { describe, test, expect, vi } from "vite-plus/test";
import { defined } from "../test-utils";
import { createBackgroundService } from "./BackgroundService";
import type { BackgroundServiceInstance } from "./BackgroundService";
import type { StoragePort } from "../infrastructure/chrome/ports/StoragePort";
import type { TabsPort } from "../infrastructure/chrome/ports/TabsPort";
import type { ActionPort } from "../infrastructure/chrome/ports/ActionPort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import type { ContextMenusPort } from "../infrastructure/chrome/ports/ContextMenusPort";

vi.setConfig({ testTimeout: 5000 });

// import はモジュール評価前に巻き上げられるため、stubGlobal は import 後で問題ない
// (chrome API は onInstalled() 呼び出し時に初めて参照される)
vi.stubGlobal("chrome", {
  contextMenus: {
    ContextType: { ACTION: "action" },
  },
});

// 実際の KOT ページは s2.ta.kingoftime.jp ドメイン。
// 定数を import すると定数の値が間違っていても通ってしまうため、リテラルで検証する。
const EXPECTED_KOT_URL = "https://s2.ta.kingoftime.jp/admin";
const EXPECTED_KOT_URL_PATTERN = "*://*.kingoftime.jp/*";

function createMockStorage(): StoragePort {
  return {
    getDashboardData: vi.fn<StoragePort["getDashboardData"]>().mockResolvedValue(null),
    setDashboardData: vi.fn<StoragePort["setDashboardData"]>().mockResolvedValue(undefined),
  };
}

function createMockAction(): ActionPort {
  return {
    onClicked: vi.fn<ActionPort["onClicked"]>(),
    setBadge: vi.fn<ActionPort["setBadge"]>().mockResolvedValue(undefined),
  };
}

function createMockTabs(): TabsPort {
  return {
    openTab: vi.fn<TabsPort["openTab"]>().mockResolvedValue(undefined),
    sendToTab: vi.fn<TabsPort["sendToTab"]>().mockResolvedValue(undefined),
    queryByUrl: vi.fn<TabsPort["queryByUrl"]>().mockResolvedValue([]),
    activateTab: vi.fn<TabsPort["activateTab"]>().mockResolvedValue(undefined),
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

function createMockContextMenus(): ContextMenusPort {
  return {
    create: vi.fn<ContextMenusPort["create"]>(),
    setChecked: vi.fn<ContextMenusPort["setChecked"]>().mockResolvedValue(undefined),
    onClicked: vi.fn<ContextMenusPort["onClicked"]>(),
  };
}

function setup(): {
  storage: StoragePort;
  action: ActionPort;
  tabs: TabsPort;
  messaging: MessagingPort;
  contextMenus: ContextMenusPort;
  service: BackgroundServiceInstance;
} {
  const storage = createMockStorage();
  const action = createMockAction();
  const tabs = createMockTabs();
  const messaging = createMockMessaging();
  const contextMenus = createMockContextMenus();
  const service = createBackgroundService(storage, action, tabs, messaging, contextMenus);
  return { storage, action, tabs, messaging, contextMenus, service };
}

describe("BackgroundService", () => {
  describe("init()", () => {
    test("registers listeners on action, contextMenus, and messaging", () => {
      const { action, contextMenus, messaging, service } = setup();
      service.init();
      expect(action.onClicked).toHaveBeenCalledTimes(1);
      expect(contextMenus.onClicked).toHaveBeenCalledTimes(1);
      expect(messaging.onMessage).toHaveBeenCalledTimes(1);
    });

    test("action.onClicked triggers openDashboardTab", async () => {
      expect.hasAssertions();
      const { storage, action, tabs, messaging, service } = setup();
      vi.mocked(messaging.getExtensionUrl).mockReturnValue("chrome-extension://id/dashboard.html");
      vi.mocked(storage.getDashboardData).mockResolvedValue({
        rows: [],
        leaveBalances: [],
        generatedAt: "2024-01-01T00:00:00.000Z",
      });
      service.init();

      const handler = defined(vi.mocked(action.onClicked).mock.calls[0]?.[0]);
      handler(1);
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      expect(messaging.getExtensionUrl).toHaveBeenCalledWith("dashboard.html");
      expect(tabs.openTab).toHaveBeenCalledWith("chrome-extension://id/dashboard.html");
    });
  });

  describe("onInstalled()", () => {
    test("creates 'KOT 画面を開く' normal menu item", () => {
      const { contextMenus, service } = setup();
      service.onInstalled();
      expect(contextMenus.create).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "open-kot",
          title: "KOT 画面を開く",
          type: "normal",
          contexts: ["action"],
        }),
      );
    });

    test("does not call storage methods", () => {
      const { storage, service } = setup();
      service.onInstalled();
      expect(storage.getDashboardData).not.toHaveBeenCalled();
      expect(storage.setDashboardData).not.toHaveBeenCalled();
    });
  });

  describe("handleContextMenuClick (via init listener)", () => {
    test("'open-kot' menu click calls openKotTab (no existing tab)", async () => {
      expect.hasAssertions();
      const { tabs, contextMenus, service } = setup();
      vi.mocked(tabs.queryByUrl).mockResolvedValue([]);
      service.init();

      const handler = defined(vi.mocked(contextMenus.onClicked).mock.calls[0]?.[0]);
      handler({ menuItemId: "open-kot" }, undefined);
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      expect(tabs.queryByUrl).toHaveBeenCalledWith(EXPECTED_KOT_URL_PATTERN);
      expect(tabs.openTab).toHaveBeenCalledWith(EXPECTED_KOT_URL);
      expect(tabs.activateTab).not.toHaveBeenCalled();
    });

    test("'open-kot' menu click calls openKotTab (existing tab found)", async () => {
      expect.hasAssertions();
      const { tabs, contextMenus, service } = setup();
      vi.mocked(tabs.queryByUrl).mockResolvedValue([1]);
      service.init();

      const handler = defined(vi.mocked(contextMenus.onClicked).mock.calls[0]?.[0]);
      handler({ menuItemId: "open-kot" }, undefined);
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      expect(tabs.queryByUrl).toHaveBeenCalledWith(EXPECTED_KOT_URL_PATTERN);
      expect(tabs.activateTab).toHaveBeenCalledWith(1);
      expect(tabs.openTab).not.toHaveBeenCalled();
    });

    test("ignores unknown menuItemId", async () => {
      expect.hasAssertions();
      const { tabs, contextMenus, service } = setup();
      service.init();

      const handler = defined(vi.mocked(contextMenus.onClicked).mock.calls[0]?.[0]);
      handler({ menuItemId: "some-other-menu" }, undefined);
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      expect(tabs.queryByUrl).not.toHaveBeenCalled();
      expect(tabs.openTab).not.toHaveBeenCalled();
    });
  });

  describe("handleMessage (via init listener)", () => {
    test("opens dashboard tab when kotdiff-open-dashboard message received", async () => {
      expect.hasAssertions();
      const { storage, tabs, messaging, service } = setup();
      vi.mocked(messaging.getExtensionUrl).mockReturnValue("chrome-extension://id/dashboard.html");
      vi.mocked(storage.getDashboardData).mockResolvedValue({
        rows: [],
        leaveBalances: [],
        generatedAt: "2024-01-01T00:00:00.000Z",
      });
      service.init();

      const handler = defined(vi.mocked(messaging.onMessage).mock.calls[0]?.[0]);
      handler({ type: "kotdiff-open-dashboard" });
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      expect(messaging.getExtensionUrl).toHaveBeenCalledWith("dashboard.html");
      expect(tabs.openTab).toHaveBeenCalledWith("chrome-extension://id/dashboard.html");
    });

    test("ignores unknown message types", async () => {
      expect.hasAssertions();
      const { tabs, messaging, service } = setup();
      service.init();

      const handler = defined(vi.mocked(messaging.onMessage).mock.calls[0]?.[0]);
      handler({ type: "unknown-message" });
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      expect(tabs.openTab).not.toHaveBeenCalled();
    });
  });
});
