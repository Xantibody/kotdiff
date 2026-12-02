export interface TimerPort {
  // Returns a cleanup function
  readonly setInterval: (callback: () => void, ms: number) => () => void;
  // Observe DOM removal and call onRemoved when element is removed
  readonly observeRemoval: (element: Element, onRemoved: () => void) => () => void;
}
