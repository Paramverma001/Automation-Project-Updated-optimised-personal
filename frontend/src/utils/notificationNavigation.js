/**
 * Resolve in-app navigation target from a notification (link field + fallbacks).
 * @param {Record<string, unknown>} notification
 * @returns {{ path: string, external: boolean } | null}
 */
export function getNotificationDestination(notification) {
  const raw = typeof notification?.link === "string" ? notification.link.trim() : "";
  if (raw) {
    if (/^https?:\/\//i.test(raw)) {
      try {
        const u = new URL(raw);
        if (u.origin === window.location.origin) {
          return { path: `${u.pathname}${u.search}${u.hash}`, external: false };
        }
        return { path: raw, external: true };
      } catch {
        return { path: raw, external: true };
      }
    }
    const path = raw.startsWith("/") ? raw : `/${raw}`;
    return { path, external: false };
  }

  const blob = `${notification?.title || ""} ${notification?.body || ""}`;
  const oid = blob.match(/\b([a-f\d]{24})\b/i);
  if (oid) {
    return { path: `/bids/${oid[1]}`, external: false };
  }
  return null;
}

/**
 * @param {import("react-router-dom").NavigateFunction} navigate
 * @param {{ path: string, external: boolean }} dest
 */
export function goToNotificationDestination(navigate, dest) {
  if (!dest) return;
  if (dest.external) {
    window.open(dest.path, "_blank", "noopener,noreferrer");
    return;
  }
  navigate(dest.path);
}
