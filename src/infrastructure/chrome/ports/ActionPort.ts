export interface ActionBadge {
  readonly text: string;
  readonly color: string;
  readonly title: string;
}

export interface ActionPort {
  readonly setBadge: (badge: ActionBadge) => Promise<void>;
  readonly getBadgeText: () => Promise<string>;
}
