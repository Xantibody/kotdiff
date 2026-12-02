import type { PermissionsPort } from "../ports/PermissionsPort";

export const chromePermissionsAdapter = {
  async requestOrigins(origins: readonly string[]): Promise<boolean> {
    try {
      return await chrome.permissions.request({ origins: [...origins] });
    } catch (error) {
      // A browser that does not know the origin as optional rejects instead of asking
      console.error("[kotdiff] permission request failed", error);
      return false;
    }
  },

  async hasOrigins(origins: readonly string[]): Promise<boolean> {
    const granted = await chrome.permissions.contains({ origins: [...origins] });
    return granted;
  },
} satisfies PermissionsPort;
