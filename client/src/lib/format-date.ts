const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const calendarDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A moment, shown as the visitor's local day. */
export const formatDay = (iso: string) => day.format(new Date(iso));

const moment = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** A moment, shown in the visitor's local time to the minute. */
export const formatMoment = (iso: string) => moment.format(new Date(iso));

/** A date without a time, such as 2026-12-01. It must not shift with the visitor's time zone. */
export const formatCalendarDay = (date: string) => calendarDay.format(new Date(`${date}T00:00:00Z`));

const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** A date without a time or year, such as "28 Dec", for chart labels. */
export const formatShortDay = (date: string) => shortDay.format(new Date(`${date}T00:00:00Z`));

const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/** The month a date is in, such as "December 2026". */
export const formatMonth = (date: string) => month.format(new Date(`${date}T00:00:00Z`));

/** The same for chart labels, such as "Dec". */
export const formatShortMonth = (date: string) => shortMonth.format(new Date(`${date}T00:00:00Z`));

/** The visitor's local day as YYYY-MM-DD, the form a date input uses. */
export function getToday() {
  const now = new Date();
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
const HOUR = 60 * 60 * 1000;

/** How long ago something happened, such as "3 hours ago" or "yesterday". */
export function formatAgo(iso: string) {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / HOUR);
  if (hours < 1) return "less than an hour ago";
  return hours < 24 ? relative.format(-hours, "hour") : relative.format(-Math.floor(hours / 24), "day");
}
