/** Finds prices, durations and dates in text as comparable values, so "$5k" matches "5,000 USD". */

const currency = String.raw`(?:[$€£₦]|\b(?:usd|eur|gbp|ngn)\b)`;
const amount = String.raw`\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|thousand|million)\b)?`;
const pricePattern = new RegExp(
  String.raw`${currency}\s?(${amount})|\b(${amount})\s?(?:usd|eur|gbp|ngn|dollars|euros|pounds|naira)\b`,
  "gi",
);
const amountPattern = new RegExp(String.raw`(?<![\w.])${amount}`, "gi");

function toAmount(text: string) {
  const value = Number.parseFloat(text.replaceAll(",", ""));
  if (/(?:k|thousand)$/i.test(text)) return value * 1000;
  if (/(?:m|million)$/i.test(text)) return value * 1_000_000;
  return value;
}

export type Figure<T> = { text: string; value: T };

export const findPrices = (text: string): Figure<number>[] =>
  [...text.matchAll(pricePattern)].map((match) => ({ text: match[0].trim(), value: toAmount((match[1] ?? match[2])!) }));

/** Any number, because a form often gives a price without its currency. */
export const findAmounts = (text: string) => new Set([...text.matchAll(amountPattern)].map((match) => toAmount(match[0])));

const words = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const quantity = String.raw`(?:\d+|${words.join("|")})`;
const durationPattern = new RegExp(
  String.raw`\b(${quantity})(?:\s?(?:-|–|to)\s?(${quantity}))?[\s-]+(hour|day|week|month|quarter|year)s?\b`,
  "gi",
);
const toQuantity = (text: string) => {
  const word = words.indexOf(text.toLowerCase());
  return word < 0 ? Number(text) : word + 1;
};

export const findDurations = (text: string): Figure<string[]>[] =>
  [...text.matchAll(durationPattern)].map(([found, from, to, unit]) => ({
    text: found,
    value: [from, to].flatMap((part) => (part ? [`${toQuantity(part)} ${unit!.toLowerCase()}`] : [])),
  }));

export type FoundDate = { day?: number; month: number; year?: number };

const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const month = String.raw`(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const toMonth = (text: string) => monthNames.indexOf(text.slice(0, 3).toLowerCase()) + 1;
const optional = (text: string | undefined) => (text ? Number(text) : undefined);

/** Each reading lists every date the text could mean: 01/02/2027 is two dates. */
export function findDates(text: string): Figure<FoundDate[]>[] {
  const all = (pattern: string, read: (parts: (string | undefined)[]) => FoundDate[]) =>
    [...text.matchAll(new RegExp(pattern, "gi"))].map((match) => ({ text: match[0], value: read(match.slice(1)) }));
  return [
    ...all(String.raw`\b(\d{4})-(\d{2})-(\d{2})\b`, ([y, m, d]) => [{ year: Number(y), month: Number(m), day: Number(d) }]),
    ...all(String.raw`\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b`, ([a, b, y]) => [
      { day: Number(a), month: Number(b), year: Number(y) },
      { day: Number(b), month: Number(a), year: Number(y) },
    ]),
    ...all(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s(?:of\s)?${month}\b\.?(?:,?\s(\d{4})\b)?`, ([d, m, y]) => [
      { day: Number(d), month: toMonth(m!), year: optional(y) },
    ]),
    ...all(String.raw`\b${month}\.?\s(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s(\d{4})\b)?`, ([m, d, y]) => [
      { day: Number(d), month: toMonth(m!), year: optional(y) },
    ]),
    ...all(String.raw`(?<!\d(?:st|nd|rd|th)?\s(?:of\s)?)\b${month}\s(\d{4})\b`, ([m, y]) => [
      { month: toMonth(m!), year: Number(y) },
    ]),
  ];
}

/** True if the known date supports everything the found one says. */
export const sameDate = (found: FoundDate, known: FoundDate) =>
  found.month === known.month &&
  (found.day === undefined || found.day === known.day) &&
  (found.year === undefined || known.year === undefined || found.year === known.year);
