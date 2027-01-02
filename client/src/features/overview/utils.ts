const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const unit = (value: number, name: string, digits: number) => {
  const rounded = Number(value.toFixed(digits));
  return `${rounded} ${name}${rounded === 1 ? "" : "s"}`;
};

/** Such as "18 minutes", "3.5 hours" or "2 days". The limits are where rounding reaches the next unit. */
export function formatDuration(seconds: number) {
  if (seconds < MINUTE) return "Under a minute";
  if (seconds < 59.5 * MINUTE) return unit(seconds / MINUTE, "minute", 0);
  if (seconds < 23.95 * HOUR) return unit(seconds / HOUR, "hour", 1);
  return unit(seconds / DAY, "day", 1);
}

/** The top of the axis: the next multiple of four, so the middle line is a whole number too. */
export const axisTop = (largest: number) => Math.max(4, Math.ceil(largest / 4) * 4);
