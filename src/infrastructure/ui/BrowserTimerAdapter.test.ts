import { describe, test, expect, vi, onTestFinished } from "vite-plus/test";
import { browserTimerAdapter } from "./BrowserTimerAdapter";

vi.setConfig({ testTimeout: 5000 });

function useFakeTimers(): void {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

function appendElement(): HTMLDivElement {
  const element = document.createElement("div");
  document.body.append(element);
  onTestFinished(() => {
    document.body.innerHTML = "";
  });
  return element;
}

describe("BrowserTimerAdapter", () => {
  describe("setInterval", () => {
    test("calls callback after specified interval", () => {
      useFakeTimers();
      const callback = vi.fn<() => void>();
      browserTimerAdapter.setInterval(callback, 1000);
      expect(callback).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(callback).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1000);
      expect(callback).toHaveBeenCalledTimes(2);
    });

    test("cleanup function cancels the interval", () => {
      useFakeTimers();
      const callback = vi.fn<() => void>();
      const cleanup = browserTimerAdapter.setInterval(callback, 1000);
      vi.advanceTimersByTime(1000);
      expect(callback).toHaveBeenCalledTimes(1);
      cleanup();
      vi.advanceTimersByTime(2000);
      expect(callback).toHaveBeenCalledTimes(1); // no more calls after cleanup
    });
  });

  describe("observeRemoval", () => {
    test("calls onRemoved when element is removed from DOM", async () => {
      expect.hasAssertions();
      const element = appendElement();
      const onRemoved = vi.fn<() => void>();
      browserTimerAdapter.observeRemoval(element, onRemoved);
      // Remove the element — MutationObserver fires asynchronously
      element.remove();
      // Flush microtasks so the MutationObserver callback runs
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      expect(onRemoved).toHaveBeenCalledWith();
    });

    test("cleanup function disconnects observer", () => {
      const element = appendElement();
      const onRemoved = vi.fn<() => void>();
      const cleanup = browserTimerAdapter.observeRemoval(element, onRemoved);
      cleanup();
      element.remove();
      expect(onRemoved).not.toHaveBeenCalled();
    });
  });
});
