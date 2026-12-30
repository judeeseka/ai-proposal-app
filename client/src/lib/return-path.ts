/** Never contacted. It only gives relative paths something to resolve against. */
const BASE = "http://app.invalid";

/** Set by proxy.ts, because a layout can't see which page was asked for. */
export const RETURN_PATH_HEADER = "x-return-path";

/** Accepts only this app's dashboard pages, so a crafted link can't send someone to another site. */
export function safeReturnPath(value: string | null) {
  if (!value || !URL.canParse(value, BASE)) return null;
  const { origin, pathname, search } = new URL(value, BASE);
  return origin === BASE && /^\/dashboard(\/|$)/.test(pathname) ? pathname + search : null;
}

/** The sign-in page, which returns to this path afterwards. */
export function signInPath(from: string | null) {
  const next = safeReturnPath(from);
  return next ? `/login?next=${encodeURIComponent(next)}` : "/login";
}
