export interface ActionPort {
  readonly onClicked: (handler: (tabId: number) => void) => void;
}
