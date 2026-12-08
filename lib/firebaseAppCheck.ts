export function shouldInitializeAppCheck(
  firebaseConfigured: boolean,
  usingEmulators: boolean,
  siteKey: string | undefined,
): boolean {
  return firebaseConfigured && !usingEmulators && Boolean(siteKey?.trim());
}
