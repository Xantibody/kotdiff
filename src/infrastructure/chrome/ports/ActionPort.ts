export interface ActionBadge {
  readonly text: string;
  readonly color: string;
  readonly title: string;
}

export interface ActionPort {
  readonly onClicked: (handler: (tabId: number) => void) => void;
  readonly setBadge: (badge: ActionBadge) => Promise<void>;
}
