import { describe, test, expect, vi } from "vite-plus/test";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Popup } from "./Popup";
import type { PopupDeps } from "./Popup";

vi.setConfig({ testTimeout: 5000 });

interface FakeOptions {
  readonly enabled?: boolean;
  readonly granted?: boolean;
}

function fakes(options: FakeOptions = {}): PopupDeps {
  return {
    storage: {
      getErrorCheck: vi
        .fn<PopupDeps["storage"]["getErrorCheck"]>()
        .mockResolvedValue({ enabled: options.enabled ?? false, timecardUrl: null }),
    },
    permissions: {
      requestOrigins: vi
        .fn<PopupDeps["permissions"]["requestOrigins"]>()
        .mockResolvedValue(options.granted ?? true),
    },
    messaging: {
      sendMessage: vi.fn<PopupDeps["messaging"]["sendMessage"]>().mockResolvedValue(undefined),
    },
    close: vi.fn<PopupDeps["close"]>(),
  };
}

// The switch stays disabled until the saved state is read
async function errorCheckSwitch(): Promise<HTMLElement> {
  const element = screen.getByRole("switch", { name: "エラー勤務を通知する" });
  await waitFor(() => {
    expect(element.hasAttribute("disabled")).toBe(false);
  });
  return element;
}

async function switchState(): Promise<string | null> {
  const element = await errorCheckSwitch();
  return element.getAttribute("aria-checked");
}

describe("Popup", () => {
  test("shows the saved state of the 15-minute check", async () => {
    expect.hasAssertions();
    render(<Popup deps={fakes({ enabled: true })} />);
    await expect(switchState()).resolves.toBe("true");
  });

  test("turning the check on asks for KOT access, then tells the background", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<Popup deps={deps} />);
    await userEvent.click(await errorCheckSwitch());
    expect(deps.permissions.requestOrigins).toHaveBeenCalledWith(["https://*.kingoftime.jp/*"]);
    expect(deps.messaging.sendMessage).toHaveBeenCalledWith({
      type: "kotdiff-error-check-switch",
      enabled: true,
    });
    await expect(switchState()).resolves.toBe("true");
  });

  test("a declined permission leaves the check off", async () => {
    expect.hasAssertions();
    const deps = fakes({ granted: false });
    render(<Popup deps={deps} />);
    await userEvent.click(await errorCheckSwitch());
    expect(deps.messaging.sendMessage).not.toHaveBeenCalled();
    await expect(switchState()).resolves.toBe("false");
  });

  test("turning the check off tells the background without asking for access", async () => {
    expect.hasAssertions();
    const deps = fakes({ enabled: true });
    render(<Popup deps={deps} />);
    await userEvent.click(await errorCheckSwitch());
    expect(deps.permissions.requestOrigins).not.toHaveBeenCalled();
    expect(deps.messaging.sendMessage).toHaveBeenCalledWith({
      type: "kotdiff-error-check-switch",
      enabled: false,
    });
  });

  test("the dashboard button asks the background to open it and closes the popup", async () => {
    expect.hasAssertions();
    const deps = fakes();
    render(<Popup deps={deps} />);
    await userEvent.click(screen.getByRole("button", { name: "ダッシュボードを開く" }));
    expect(deps.messaging.sendMessage).toHaveBeenCalledWith({ type: "kotdiff-open-dashboard" });
    expect(deps.close).toHaveBeenCalledTimes(1);
  });
});
