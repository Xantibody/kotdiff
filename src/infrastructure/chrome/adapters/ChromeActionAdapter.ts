import type { ActionBadge, ActionPort } from "../ports/ActionPort";

export const chromeActionAdapter = {
  onClicked(handler: (tabId: number) => void): void {
    chrome.action.onClicked.addListener((tab) => {
      if (tab.id !== undefined) {
        handler(tab.id);
      }
    });
  },

  async setBadge(badge: ActionBadge): Promise<void> {
    await Promise.all([
      chrome.action.setBadgeText({ text: badge.text }),
      chrome.action.setBadgeBackgroundColor({ color: badge.color }),
      chrome.action.setTitle({ title: badge.title }),
    ]);
  },
} satisfies ActionPort;
