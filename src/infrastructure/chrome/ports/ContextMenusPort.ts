export interface ContextMenuCreateProps {
  readonly id: string;
  readonly title: string;
  readonly type?: "checkbox" | "normal" | "radio" | "separator";
  readonly contexts?: readonly chrome.contextMenus.ContextType[];
  readonly checked?: boolean;
}

export interface ContextMenuInfo {
  readonly menuItemId: string | number;
  readonly checked?: boolean;
}

export interface ContextMenusPort {
  readonly create: (props: ContextMenuCreateProps) => void;
  readonly setChecked: (id: string, checked: boolean) => Promise<void>;
  readonly onClicked: (handler: (info: ContextMenuInfo, tabId?: number) => void) => void;
}
