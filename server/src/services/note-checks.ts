import { findAmounts, findDates, findDurations, type FoundDate, sameDate } from "../utils/find-figures.js";
import type { Intake } from "../utils/validators.js";

const isReal = ({ day, month }: FoundDate) => month >= 1 && month <= 12 && (!day || day <= 31);

/** True if the note gives this exact day, in a form that can only be read one way. */
function namesDay(note: string, iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return findDates(note).some(({ value }) => {
    const readings = new Set(value.filter(isReal).map((date) => `${date.year}-${date.month}-${date.day}`));
    return readings.size === 1 && readings.has(`${year}-${month}-${day}`);
  });
}

/** True if every date, duration and other number is in the note, in any form. */
function figuresMatch(note: string, text: string) {
  const known = { dates: findDates(note).flatMap(({ value }) => value), durations: findDurations(note).flatMap(({ value }) => value) };
  const dates = findDates(text);
  const durations = findDurations(text);
  const rest = [...dates, ...durations].reduce((left, { text: found }) => left.replace(found, " "), text);
  const amounts = findAmounts(note);
  return (
    dates.every(({ value }) => value.some((found) => known.dates.some((date) => sameDate(found, date)))) &&
    durations.every(({ value }) => value.every((found) => known.durations.includes(found))) &&
    [...findAmounts(rest)].every((amount) => amounts.has(amount))
  );
}

/** Claude may only copy these (FR-7), so a value the note doesn't back up is left for the salesperson. */
export function isSupported(field: keyof Intake, value: string, note: string) {
  if (field === "clientEmail") return note.toLowerCase().includes(value.toLowerCase());
  if (field === "dateOfCall") return namesDay(note, value);
  if (field === "proposedTimeline" || field === "estimatedPricing") return figuresMatch(note, value);
  return true;
}
