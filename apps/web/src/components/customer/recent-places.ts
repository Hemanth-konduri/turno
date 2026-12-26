const key = 'turno-recent-places';
export function recentPlaces(): string[] {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || '[]');
    return Array.isArray(data)
      ? data.filter((id) => typeof id === 'string').slice(0, 12)
      : [];
  } catch {
    return [];
  }
}
export function rememberPlace(id: string | null) {
  try {
    if (id && !saveRecent()) return;
    if (!id) sessionStorage.removeItem(key);
    else
      sessionStorage.setItem(
        key,
        JSON.stringify(
          [id, ...recentPlaces().filter((p) => p !== id)].slice(0, 12),
        ),
      );
  } catch {
    /* Private browsing may block storage. */
  }
}

export function saveRecent() {
  try {
    return sessionStorage.getItem('turno-hide-recent') !== '1';
  } catch {
    return false;
  }
}
export function setRecentEnabled(enabled: boolean) {
  sessionStorage.setItem('turno-hide-recent', enabled ? '0' : '1');
  if (!enabled) rememberPlace(null);
}
