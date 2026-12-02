export interface PermissionsPort {
  // Must run in response to a user action (a menu click). Resolves false when the user
  // declines or the browser refuses the request
  readonly requestOrigins: (origins: readonly string[]) => Promise<boolean>;
}
