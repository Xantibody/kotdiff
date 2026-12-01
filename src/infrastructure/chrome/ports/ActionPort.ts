export interface ActionPort {
  onClicked: (handler: (tabId: number) => void) => void;
}
