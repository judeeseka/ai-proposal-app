const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const calendarDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A moment, shown as the visitor's local day. */
export const formatDay = (iso: string) => day.format(new Date(iso));

/** A date without a time, such as 2026-12-01. It must not shift with the visitor's time zone. */
export const formatCalendarDay = (date: string) => calendarDay.format(new Date(`${date}T00:00:00Z`));
