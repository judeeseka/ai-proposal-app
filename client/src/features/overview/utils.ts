import { formatMonth, formatShortDay, formatShortMonth } from "@/lib/format-date";
import type { Period } from "./types";

/** Month is the default, and keeps the plain address. */
export const toPeriod = (value: string | null): Period => (value === "week" || value === "year" ? value : "month");

type PeriodView = {
  label: string;
  description: string;
  /** The name of one bar, in full and under the chart, where every nth has room, counting back from the latest. */
  name: (start: string) => string;
  tick: (start: string) => string;
  tickEvery: number;
};

export const periodViews: Record<Period, PeriodView> = {
  week: { label: "Week", description: "The last 7 days.", name: formatShortDay, tick: formatShortDay, tickEvery: 2 },
  month: { label: "Month", description: "The last 30 days.", name: formatShortDay, tick: formatShortDay, tickEvery: 7 },
  year: { label: "Year", description: "The last 12 months.", name: formatMonth, tick: formatShortMonth, tickEvery: 2 },
};

/** The top of the axis: the next multiple of four, so the middle line is a whole number too. */
export const axisTop = (largest: number) => Math.max(4, Math.ceil(largest / 4) * 4);
