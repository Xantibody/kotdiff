import { describe, expect, test, vi } from "vite-plus/test";
import { chromePermissionsAdapter } from "./ChromePermissionsAdapter";

vi.setConfig({ testTimeout: 5000 });

const mockRequest =
  vi.fn<(permissions: { readonly origins?: readonly string[] }) => Promise<boolean>>();
const mockContains =
  vi.fn<(permissions: { readonly origins?: readonly string[] }) => Promise<boolean>>();
vi.stubGlobal("chrome", { permissions: { request: mockRequest, contains: mockContains } });

describe("ChromePermissionsAdapter", () => {
  test("asks for the origins and passes the user's answer on", async () => {
    expect.hasAssertions();
    mockRequest.mockResolvedValue(true);
    await expect(chromePermissionsAdapter.requestOrigins(["https://*.example.jp/*"])).resolves.toBe(
      true,
    );
    expect(mockRequest).toHaveBeenCalledWith({ origins: ["https://*.example.jp/*"] });
  });

  test("treats a refused request as declined", async () => {
    expect.hasAssertions();
    mockRequest.mockRejectedValue(new Error("not optional"));
    vi.spyOn(console, "error").mockReturnValue(undefined);
    await expect(chromePermissionsAdapter.requestOrigins(["https://*.example.jp/*"])).resolves.toBe(
      false,
    );
  });

  test("tells whether the origins are already granted", async () => {
    expect.hasAssertions();
    mockContains.mockResolvedValue(true);
    await expect(chromePermissionsAdapter.hasOrigins(["https://*.example.jp/*"])).resolves.toBe(
      true,
    );
    expect(mockContains).toHaveBeenCalledWith({ origins: ["https://*.example.jp/*"] });
  });
});
