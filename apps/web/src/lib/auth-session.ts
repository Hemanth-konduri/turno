/** Clears credentials retained by older versions when a browser upgrades. */
export function clearLegacySession() {
  try {
    window.sessionStorage.removeItem('turno.auth.session');
  } catch {
    /* Storage can be disabled. */
  }
}
