import { describe, test, expect, vi } from "vite-plus/test";
import {
  createDiffCell,
  createDiffHeader,
  updateDiffCell,
  createInProgressDiffCell,
  createEmptyDiffCell,
  highlightBreakCellIfInsufficient,
  updateEstimatedWorkCell,
} from "./DiffColumnRenderer";
import { KOTDIFF_MARKER_CLASS, WARNING_COLOR } from "./styles";

vi.setConfig({ testTimeout: 5000 });

describe("createDiffHeader", () => {
  test("creates th with '差分' text", () => {
    const th = createDiffHeader();
    expect(th.tagName).toBe("TH");
    const p = th.querySelector("p");
    expect(p).not.toBeNull();
    expect(p?.textContent).toBe("差分");
  });

  test("has correct marker class", () => {
    const th = createDiffHeader();
    expect(th.classList.contains(KOTDIFF_MARKER_CLASS)).toBe(true);
  });
});

describe("createDiffCell", () => {
  test("positive value shows '+' prefix and green color", () => {
    const td = createDiffCell(2);
    expect(td.textContent).toMatch(/^\+/u);
    expect(td.style.color).toBe("green");
  });

  test("zero value shows '+' prefix and green color", () => {
    const td = createDiffCell(0);
    expect(td.textContent).toMatch(/^\+/u);
    expect(td.style.color).toBe("green");
  });

  test("negative value shows '-' prefix and red color", () => {
    const td = createDiffCell(-1);
    expect(td.textContent).toMatch(/^-/u);
    expect(td.style.color).toBe("red");
  });

  test("has correct marker class", () => {
    const td = createDiffCell(1);
    expect(td.classList.contains(KOTDIFF_MARKER_CLASS)).toBe(true);
  });
});

describe("createInProgressDiffCell", () => {
  test("has italic style", () => {
    const td = createInProgressDiffCell(1);
    expect(td.style.fontStyle).toBe("italic");
  });

  test("has opacity 0.5", () => {
    const td = createInProgressDiffCell(1);
    expect(td.style.opacity).toBe("0.5");
  });

  test("inherits diff cell behavior for positive value", () => {
    const td = createInProgressDiffCell(3);
    expect(td.textContent).toMatch(/^\+/u);
    expect(td.style.color).toBe("green");
  });

  test("inherits diff cell behavior for negative value", () => {
    const td = createInProgressDiffCell(-2);
    expect(td.textContent).toMatch(/^-/u);
    expect(td.style.color).toBe("red");
  });
});

describe("createEmptyDiffCell", () => {
  test("creates td with marker class and no text", () => {
    const td = createEmptyDiffCell();
    expect(td.tagName).toBe("TD");
    expect(td.classList.contains(KOTDIFF_MARKER_CLASS)).toBe(true);
    expect(td.textContent).toBe("");
  });
});

describe("updateDiffCell", () => {
  test("changes text and color for positive value", () => {
    const td = document.createElement("td");
    updateDiffCell(td, 3);
    expect(td.textContent).toMatch(/^\+/u);
    expect(td.style.color).toBe("green");
  });

  test("changes text and color for negative value", () => {
    const td = document.createElement("td");
    updateDiffCell(td, -2);
    expect(td.textContent).toMatch(/^-/u);
    expect(td.style.color).toBe("red");
  });

  test("updates existing cell text", () => {
    const td = createDiffCell(1);
    updateDiffCell(td, -5);
    expect(td.textContent).toMatch(/^-/u);
    expect(td.style.color).toBe("red");
  });
});

describe("highlightBreakCellIfInsufficient", () => {
  test("highlights REST_MINUTE cell when break is insufficient", () => {
    const row = document.createElement("tr");
    const breakCell = document.createElement("td");
    breakCell.dataset.htSortIndex = "REST_MINUTE";
    row.append(breakCell);

    // 8h work with 0.5h break — insufficient (6h 超の勤務には 45 分必要)
    highlightBreakCellIfInsufficient(row, 8, 0.5);
    // 色の正規化 (#ffcccc → rgb(...)) は DOM 実装ごとに違うため、同じ値を設定した要素と比べる
    const expected = document.createElement("td");
    expected.style.backgroundColor = WARNING_COLOR;
    expect(breakCell.style.backgroundColor).toBe(expected.style.backgroundColor);
  });

  test("does not highlight when break is sufficient", () => {
    const row = document.createElement("tr");
    const breakCell = document.createElement("td");
    breakCell.dataset.htSortIndex = "REST_MINUTE";
    row.append(breakCell);

    // 8h work with 1h break — sufficient
    highlightBreakCellIfInsufficient(row, 8, 1);
    expect(breakCell.style.backgroundColor).toBe("");
  });

  test("does nothing when REST_MINUTE cell not found", () => {
    const row = document.createElement("tr");
    // No break cell — should not throw
    expect(() => highlightBreakCellIfInsufficient(row, 8, 0.5)).not.toThrow();
  });
});

describe("updateEstimatedWorkCell", () => {
  test("updates p element text and applies italic+opacity styles", () => {
    const cell = document.createElement("td");
    const p = document.createElement("p");
    p.textContent = "old";
    cell.append(p);

    updateEstimatedWorkCell(cell, 7.5);
    expect(p.textContent).toBe("7:30");
    expect(p.style.fontStyle).toBe("italic");
    expect(p.style.opacity).toBe("0.5");
  });

  test("does nothing when p element not found", () => {
    const cell = document.createElement("td");
    expect(() => updateEstimatedWorkCell(cell, 7.5)).not.toThrow();
  });
});
