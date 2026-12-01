export interface MessagingPort {
  readonly onMessage: (handler: (msg: unknown) => void) => void;
  readonly sendMessage: (msg: unknown) => Promise<void>;
  readonly getExtensionUrl: (path: string) => string;
}
