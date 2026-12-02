export interface PermissionsPort {
  // Must run in response to a user action (a click in the popup). Resolves false when the user
  // declines or the browser refuses the request
  readonly requestOrigins: (origins: readonly string[]) => Promise<boolean>;
  // Whether the origins are already granted. Asks the user nothing
  readonly hasOrigins: (origins: readonly string[]) => Promise<boolean>;
}
