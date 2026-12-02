import { describe, test, expect, vi, onTestFinished } from "vite-plus/test";

import { defined } from "../test-utils";
import { createContentScriptService } from "./ContentScriptService";
import type { ContentScriptServiceInstance } from "./ContentScriptService";
import type { StoragePort } from "../infrastructure/chrome/ports/StoragePort";
import type { MessagingPort } from "../infrastructure/chrome/ports/MessagingPort";
import type { TimerPort } from "../infrastructure/ui/ports/TimerPort";
import type { DomReadyPort } from "../infrastructure/ui/ports/DomReadyPort";

vi.setConfig({ testTimeout: 5000 });

function createMockTimer(): TimerPort {
  return {
    setInterval: vi.fn<TimerPort["setInterval"]>().mockReturnValue(() => {}),
    observeRemoval: vi.fn<TimerPort["observeRemoval"]>().mockReturnValue(() => {}),
  };
}

// browserTimerAdapter.observeRemoval 相当の動きを手動で発火できるタイマー。
// 実 MutationObserver を使うとテスト間で監視が残るため、契約だけを再現する。
function createRemovalFiringTimer(): { timer: TimerPort; fireRemovals: () => void } {
  const watched: { el: Element; onRemoved: () => void }[] = [];
  const timer: TimerPort = {
    setInterval: vi.fn<TimerPort["setInterval"]>().mockReturnValue(() => {}),
    observeRemoval: vi
      .fn<TimerPort["observeRemoval"]>()
      .mockImplementation((el: Element, onRemoved: () => void) => {
        const entry = { el, onRemoved };
        watched.push(entry);
        return () => {
          const i = watched.indexOf(entry);
          if (i !== -1) {
            watched.splice(i, 1);
          }
        };
      }),
  };
  return {
    timer,
    fireRemovals() {
      // 発火は一度きり (browserTimerAdapter は onRemoved 後に disconnect する)
      for (const { el, onRemoved } of watched.splice(0)) {
        if (!document.contains(el)) {
          onRemoved();
        }
      }
    },
  };
}

function createMockDom(): DomReadyPort {
  return {
    querySelector: vi.fn<DomReadyPort["querySelector"]>().mockReturnValue(null),
    querySelectorAll: vi.fn<DomReadyPort["querySelectorAll"]>().mockReturnValue([]),
    createElement: (tag) => document.createElement(tag),
    waitForElement: vi.fn<DomReadyPort["waitForElement"]>(),
    reload: vi.fn<DomReadyPort["reload"]>(),
  };
}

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

// Today's date as KOT writes it (JST), so a default row belongs to this month's timecard
function jstTodayText(): string {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const mm = String(jst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(jst.getUTCDate()).padStart(2, "0");
  return `${mm}/${dd}`;
}

function createKotRow(cellOverrides: Readonly<Record<string, string>> = {}): HTMLTableRowElement {
  const tr = document.createElement("tr");

  const defaultCells: readonly (readonly [string, string])[] = [
    ["WORK_DAY", jstTodayText()],
    ["WORK_DAY_TYPE", "平日"],
    ["SCHEDULE", ""],
    ["FIXED_WORK_MINUTE", "8.00"],
    ["ALL_WORK_MINUTE", "8.00"],
    ["REST_MINUTE", "1.00"],
    ["START_TIMERECORD", "09:00"],
    ["END_TIMERECORD", "18:00"],
    ["REST_START_TIMERECORD", ""],
    ["REST_END_TIMERECORD", ""],
  ];
  const cells = defaultCells.map(([sortIndex, text]): readonly [string, string] => [
    sortIndex,
    cellOverrides[sortIndex] ?? text,
  ]);

  for (const [sortIndex, text] of cells) {
    const td = document.createElement("td");
    td.dataset.htSortIndex = sortIndex;
    if (
      ["FIXED_WORK_MINUTE", "ALL_WORK_MINUTE", "REST_MINUTE", "OVERTIME_WORK_MINUTE"].includes(
        sortIndex,
      )
    ) {
      const p = document.createElement("p");
      p.textContent = text;
      td.append(p);
    } else {
      td.textContent = text;
    }
    tr.append(td);
  }
  return tr;
}

function createKotTable(cellOverrides: Readonly<Record<string, string>> = {}): HTMLTableElement {
  const table = document.createElement("table");

  // ヘッダ行付きの thead
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const th = document.createElement("th");
  th.textContent = "日付";
  headerRow.append(th);
  thead.append(headerRow);

  // 勤務済み1行の tbody
  const tbody = document.createElement("tbody");
  tbody.append(createKotRow(cellOverrides));

  table.append(thead);
  table.append(tbody);
  return table;
}

function setup(): {
  storage: StoragePort;
  messaging: MessagingPort;
  service: ContentScriptServiceInstance;
} {
  const storage = createMockStorage();
  const messaging = createMockMessaging();
  const service = createContentScriptService(storage, messaging);
  onTestFinished(() => {
    for (const el of document.querySelectorAll(".kotdiff-injected")) {
      el.remove();
    }
  });
  return { storage, messaging, service };
}

function mountKotTable(table: HTMLTableElement = createKotTable()): HTMLTableElement {
  const wrapper = document.createElement("div");
  wrapper.classList.add("htBlock-adjastableTableF_inner");
  wrapper.append(table);
  document.body.append(wrapper);
  onTestFinished(() => {
    wrapper.remove();
  });
  return table;
}

function useFakeTimers(now: Date): void {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

// 出勤打刻あり・退勤打刻なしで日付を越えると、KOT は行をエラー勤務にする
function mountErrorRow(dateText: string): HTMLTableElement {
  const table = createKotTable({
    WORK_DAY: dateText,
    ALL_WORK_MINUTE: "",
    START_TIMERECORD: "A\n10:13\n",
    END_TIMERECORD: "",
  });
  table.querySelector('td[data-ht-sort-index="WORK_DAY"]')?.classList.add("specific-uncomplete");
  return mountKotTable(table);
}

function bannerText(): string {
  return document.querySelector("div.kotdiff-injected")?.textContent ?? "";
}

function errorWorkItems(): (string | null)[] {
  return [...document.querySelectorAll("div.kotdiff-injected details li")].map(
    (li) => li.textContent,
  );
}

describe("ContentScriptService", () => {
  describe("run()", () => {
    test("returns early when the diff header already exists in the table", () => {
      const { service } = setup();
      // 注入済み状態を再現: 対象テーブル内に差分ヘッダ th がある
      const table = createKotTable();
      const th = document.createElement("th");
      th.classList.add("kotdiff-injected");
      table.querySelector("thead tr")?.append(th);
      mountKotTable(table);

      const consoleSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
      onTestFinished(() => {
        consoleSpy.mockRestore();
      });

      service.run();

      expect(consoleSpy).toHaveBeenCalledWith("[kotdiff] already injecting or injected");
    });

    test("stale kotdiff element outside the table does not block injection", () => {
      const { storage, messaging } = setup();
      // KOT の再描画でテーブルの差分列は消えるがバナー div は残る
      const staleBanner = document.createElement("div");
      staleBanner.classList.add("kotdiff-injected");
      document.body.append(staleBanner);

      const table = mountKotTable();

      const localService = createContentScriptService(storage, messaging, createMockTimer());
      localService.run();

      expect(table.querySelector("thead tr th.kotdiff-injected")).not.toBeNull();
    });

    test("repeated run() calls while waiting for the table do not double-inject", () => {
      const { storage, messaging } = setup();
      const mockDom = createMockDom();
      const localService = createContentScriptService(
        storage,
        messaging,
        createMockTimer(),
        mockDom,
      );

      localService.run();
      localService.run();

      // Second call should be blocked by the injecting flag — waitForElement called at most once
      expect(mockDom.waitForElement).toHaveBeenCalledTimes(1);
    });

    test("resets injecting flag on waitForElement timeout so run() can retry", () => {
      const { storage, messaging } = setup();
      const mockDom = createMockDom();
      const localService = createContentScriptService(
        storage,
        messaging,
        createMockTimer(),
        mockDom,
      );

      localService.run();
      expect(mockDom.waitForElement).toHaveBeenCalledTimes(1);

      // テーブルが現れないまま — アダプタが onTimeout を発火する
      const options = vi.mocked(mockDom.waitForElement).mock.calls[0]?.[2];
      options?.onTimeout?.();

      // injecting フラグが解放され、後続の run() が再び待機を開始できる
      localService.run();
      expect(mockDom.waitForElement).toHaveBeenCalledTimes(2);
    });
  });

  describe("inject() integration", () => {
    test("injects diff column header into KOT-style table", () => {
      const { storage, messaging } = setup();
      const table = mountKotTable();

      const localService = createContentScriptService(storage, messaging, createMockTimer());
      localService.run();

      // A kotdiff-injected marker should exist (from header or cell)
      expect(document.querySelector(".kotdiff-injected")).not.toBeNull();

      // Diff column header should be added
      const diffTh = table.querySelector("thead tr th.kotdiff-injected");
      expect(diffTh).not.toBeNull();
      expect(diffTh?.querySelector("p")?.textContent).toBe("差分");
    });

    test("injects diff cell into each row of KOT-style table", () => {
      const { storage, messaging } = setup();
      const table = mountKotTable();

      const localService = createContentScriptService(storage, messaging, createMockTimer());
      localService.run();

      // tbody row should have an extra td cell
      const tbodyRow = table.querySelector("tbody tr");
      expect(tbodyRow).not.toBeNull();
      const extraTd = tbodyRow?.querySelector("td.kotdiff-injected");
      expect(extraTd).not.toBeNull();
      // 8h actual - 8h expected = 0 diff → "+0:00"
      expect(extraTd?.textContent).toBe("+0:00");
    });

    test("cross-midnight in-progress row (uncomplete, dated yesterday) gets in-progress diff cell", () => {
      const { storage, messaging } = setup();
      // JST 07/03 00:08 — still working since 07/02 (UTC 表記でタイムゾーン非依存にする)
      useFakeTimers(new Date("2026-07-02T15:08:00Z"));

      const table = createKotTable({
        WORK_DAY: "07/02（木）",
        ALL_WORK_MINUTE: "",
        START_TIMERECORD: "A\n10:13\n",
        END_TIMERECORD: "",
        REST_START_TIMERECORD: "A\n11:48\nA\n20:13\n",
        REST_END_TIMERECORD: "A\n12:41\nA\n23:24\n",
      });
      // KOT marks the previous day's row as error work when midnight passes without clock-out
      table
        .querySelector('td[data-ht-sort-index="WORK_DAY"]')
        ?.classList.add("specific-uncomplete");
      mountKotTable(table);

      const mockTimer = createMockTimer();
      const localService = createContentScriptService(storage, messaging, mockTimer);
      localService.run();

      // Work 10:13→24:08 minus breaks (0:53 + 3:11) = 9:51 → diff vs 8h = +1:51
      const diffCell = table.querySelector<HTMLTableCellElement>("tbody tr td.kotdiff-injected");
      expect(diffCell).not.toBeNull();
      expect(diffCell?.textContent).toBe("+1:51");
      expect(diffCell?.style.fontStyle).toBe("italic");

      // Periodic updates must keep running for the cross-midnight row
      expect(mockTimer.setInterval).toHaveBeenCalledTimes(1);
    });

    test("uncomplete yesterday row is not in-progress when today's row has a clock-in", () => {
      const { storage, messaging } = setup();
      // JST 07/03 10:00 — 今日09:00に出勤済み。前日行は退勤打刻忘れのエラーであり、
      // 日跨ぎ勤務の継続中ではない(UTC 表記でタイムゾーン非依存にする)
      useFakeTimers(new Date("2026-07-03T01:00:00Z"));

      // 前日: 出勤打刻あり・退勤打刻なし → KOT はエラー勤務にする
      const table = createKotTable({
        WORK_DAY: "07/02（木）",
        ALL_WORK_MINUTE: "",
        START_TIMERECORD: "A\n10:13\n",
        END_TIMERECORD: "",
      });
      table
        .querySelector('td[data-ht-sort-index="WORK_DAY"]')
        ?.classList.add("specific-uncomplete");
      // 当日: 出勤済みで勤務中
      table.querySelector("tbody")?.append(
        createKotRow({
          WORK_DAY: "07/03（金）",
          ALL_WORK_MINUTE: "",
          START_TIMERECORD: "A\n09:00\n",
          END_TIMERECORD: "",
        }),
      );
      mountKotTable(table);

      const mockTimer = createMockTimer();
      const localService = createContentScriptService(storage, messaging, mockTimer);
      localService.run();

      const diffCells = table.querySelectorAll<HTMLTableCellElement>(
        "tbody tr td.kotdiff-injected",
      );
      expect(
        [...diffCells].map((td) => ({
          text: td.textContent,
          italic: td.style.fontStyle === "italic",
        })),
      ).toStrictEqual([
        // 前日行は単なる打刻エラー — 進行中差分は表示しない
        { text: "", italic: false },
        // 当日行が唯一の進行中行: 09:00→10:00 = 1h → 1h - 8h = -7:00
        { text: "-7:00", italic: true },
      ]);

      // 定期更新ループはちょうど1つ
      expect(mockTimer.setInterval).toHaveBeenCalledTimes(1);
    });

    test("banner shows clock-out target while working today (issue #53)", () => {
      const { storage, messaging } = setup();
      // JST 07/03 10:00 — 今日 09:00 出勤で勤務中（UTC 表記でタイムゾーン非依存にする）
      useFakeTimers(new Date("2026-07-03T01:00:00Z"));

      mountKotTable(
        createKotTable({
          WORK_DAY: "07/03（金）",
          ALL_WORK_MINUTE: "",
          START_TIMERECORD: "A\n09:00\n",
          END_TIMERECORD: "",
        }),
      );

      const localService = createContentScriptService(storage, messaging, createMockTimer());
      localService.run();

      // 貯金 0・実働 1h → 残り 7h、退勤目安 = 10:00 + 7h = 17:00
      const banner = document.querySelector("div.kotdiff-injected");
      expect(banner?.textContent).toContain("あと 7:00 で貯金±0");
      expect(banner?.textContent).toContain("退勤目安 17:00");
    });

    describe("error work warning (issue #45, #52)", () => {
      test("banner folds a past error row under its count, with the day, time and punch", () => {
        const { storage, messaging } = setup();
        // JST 07/03 10:00 (UTC 表記でタイムゾーン非依存にする)
        useFakeTimers(new Date("2026-07-03T01:00:00Z"));
        mountErrorRow("07/01（水）");

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(document.querySelector("div.kotdiff-injected details summary")?.textContent).toBe(
          "⚠ エラー勤務 1日は修正されるまで時間貯金に反映されません",
        );
        expect(errorWorkItems()).toStrictEqual(["07/01（水） 10:13 出勤の退勤打刻がない"]);
      });

      test("a row still being worked across midnight is not an error", () => {
        const { storage, messaging } = setup();
        // JST 07/03 00:08 — 07/02 から勤務を続けている
        useFakeTimers(new Date("2026-07-02T15:08:00Z"));
        mountErrorRow("07/02（木）");

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(bannerText()).not.toContain("エラー勤務");
      });

      test("yesterday's open row is an error once today's row has a clock-in", () => {
        const { storage, messaging } = setup();
        // JST 07/03 10:00 — 今日 09:00 に出勤済みなので、前日行は退勤打刻の漏れ
        useFakeTimers(new Date("2026-07-03T01:00:00Z"));
        const table = mountErrorRow("07/02（木）");
        table.querySelector("tbody")?.append(
          createKotRow({
            WORK_DAY: "07/03（金）",
            ALL_WORK_MINUTE: "",
            START_TIMERECORD: "A\n09:00\n",
            END_TIMERECORD: "",
          }),
        );

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(errorWorkItems()).toStrictEqual(["07/02（木） 10:13 出勤の退勤打刻がない"]);
      });

      // The background shows the count on the toolbar icon
      test("tells the background this month's error days", () => {
        const { storage, messaging } = setup();
        useFakeTimers(new Date("2026-07-03T01:00:00Z"));
        const table = mountErrorRow("07/01（水）");
        table.querySelector("tbody")?.append(createKotRow({ WORK_DAY: "07/03（金）" }));

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(messaging.sendMessage).toHaveBeenCalledWith({
          type: "kotdiff-timecard-viewed",
          timecardUrl: null,
          pageUrl: location.href,
          errorWork: ["07/01（水） 10:13 出勤の退勤打刻がない"],
        });
      });

      test("does not tell the background about a timecard of another month", () => {
        const { storage, messaging } = setup();
        useFakeTimers(new Date("2026-08-03T01:00:00Z"));
        mountErrorRow("07/01（水）");

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(messaging.sendMessage).not.toHaveBeenCalledWith(
          expect.objectContaining({ type: "kotdiff-timecard-viewed" }),
        );
      });

      // The debug page then says why the badge did not change after opening KOT
      test("writes to the debug log which days the other month's timecard holds", () => {
        const { storage, messaging } = setup();
        useFakeTimers(new Date("2026-08-03T01:00:00Z"));
        mountErrorRow("07/01（水）");

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(messaging.sendMessage).toHaveBeenCalledWith({
          type: "kotdiff-page-log",
          level: "info",
          message: expect.stringContaining(
            "No row for today in this timecard (07/01（水） to 07/01（水）)",
          ),
        });
      });
    });

    // The dashboard keeps one month. Saving another month's timecard would replace this month's
    describe("which month is saved for the dashboard", () => {
      test("saves this month's timecard", () => {
        const { storage, messaging } = setup();
        mountKotTable();

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(storage.setDashboardData).toHaveBeenCalledTimes(1);
      });

      test("does not save a timecard of another month", () => {
        const { storage, messaging } = setup();
        useFakeTimers(new Date("2026-08-03T01:00:00Z"));
        mountKotTable(createKotTable({ WORK_DAY: "07/01（水）" }));

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(storage.setDashboardData).not.toHaveBeenCalled();
        // The diff column is still added; only the save is skipped
        expect(document.querySelector("th.kotdiff-injected")).not.toBeNull();
      });
    });

    // KOT lets the company choose the columns. Without these two the numbers would all be
    // wrong (every day unworked), so the banner says what is missing instead
    describe("a table without the columns the diff needs", () => {
      test("names the missing column and shows no numbers", () => {
        const { storage, messaging } = setup();
        const table = createKotTable();
        table.querySelector('td[data-ht-sort-index="ALL_WORK_MINUTE"]')?.remove();
        mountKotTable(table);

        createContentScriptService(storage, messaging, createMockTimer()).run();

        expect(bannerText()).toBe(
          "⚠ KotDiff: 勤怠の表に「労働合計」の列が無いので、差分を計算できません。KOT の表示項目を確かめてください",
        );
        expect(storage.setDashboardData).not.toHaveBeenCalled();
        expect(messaging.sendMessage).toHaveBeenCalledWith({
          type: "kotdiff-page-log",
          level: "error",
          message: "Timecard table has no column: 労働合計",
        });
      });
    });

    test("scrapes statutory overtime from flex summary table into dashboard data", () => {
      const { storage, messaging } = setup();
      mountKotTable();

      // フレックスタイム集計 [残業時間詳細] 相当のテーブル
      const flexDiv = document.createElement("div");
      flexDiv.innerHTML = `
        <table>
          <thead><tr><th><p>基準内労働時間</p></th><th><p>基準外労働時間</p></th></tr></thead>
          <tbody><tr><td>152.00</td><td>5.31</td></tr></tbody>
        </table>
      `;
      document.body.append(flexDiv);
      onTestFinished(() => {
        flexDiv.remove();
      });

      const localService = createContentScriptService(storage, messaging, createMockTimer());
      localService.run();

      const saved = vi.mocked(storage.setDashboardData).mock.calls[0]?.[0];
      expect(saved?.statutoryOvertime).toBeCloseTo(5 + 31 / 60, 5);
    });

    test("re-injects diff column when KOT replaces the table", async () => {
      expect.hasAssertions();
      const { storage, messaging } = setup();
      const table = mountKotTable();
      const wrapper = defined(table.parentElement);

      const { timer, fireRemovals } = createRemovalFiringTimer();
      const localService = createContentScriptService(storage, messaging, timer);
      localService.run();
      expect(table.querySelector("thead tr th.kotdiff-injected")).not.toBeNull();

      // KOT の再描画: 差分列付きの旧テーブルが差し替えられ、バナーは残る
      const newTable = createKotTable();
      table.remove();
      wrapper.append(newTable);
      fireRemovals();

      await vi.waitFor(() => {
        expect(newTable.querySelector("thead tr th.kotdiff-injected")).not.toBeNull();
      });

      // 新テーブルの各行に差分セルがちょうど1つ注入される
      expect(newTable.querySelectorAll("tbody tr td.kotdiff-injected")).toHaveLength(1);
      // 再注入前に残骸バナーが除去され、バナーは1つだけ残る
      expect(document.querySelectorAll("div.kotdiff-injected")).toHaveLength(1);
    });

    test("does not re-inject when the new table already has a diff header", async () => {
      expect.hasAssertions();
      const { storage, messaging } = setup();
      const table = mountKotTable();

      const { timer, fireRemovals } = createRemovalFiringTimer();
      const localService = createContentScriptService(storage, messaging, timer);
      localService.run();
      expect(storage.setDashboardData).toHaveBeenCalledTimes(1);

      // 旧ヘッダは除去されたが、テーブルには既に差分ヘッダが再度存在する
      // (例: 別の注入経路が先に再描画を処理済みのケース)
      table.querySelector("thead tr th.kotdiff-injected")?.remove();
      const replacementHeader = document.createElement("th");
      replacementHeader.classList.add("kotdiff-injected");
      table.querySelector("thead tr")?.append(replacementHeader);

      fireRemovals();
      await Promise.resolve();
      await Promise.resolve();

      // 2回目の注入は起きない
      expect(storage.setDashboardData).toHaveBeenCalledTimes(1);
      expect(table.querySelectorAll("thead tr th.kotdiff-injected")).toHaveLength(1);
    });

    test("injectDashboardButton is always called unconditionally", () => {
      const { storage, messaging } = setup();
      mountKotTable();

      const localService = createContentScriptService(storage, messaging, createMockTimer());
      localService.run();

      // Dashboard button injection is unconditional — button should be inside the banner div
      const banner = document.querySelector("div.kotdiff-injected");
      expect(banner?.querySelector("button")).not.toBeNull();
    });
  });
});
