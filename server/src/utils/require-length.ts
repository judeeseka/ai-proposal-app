import { UnprocessableEntityError } from "./errors/http-error.js";
import { materialLimits } from "./validators.js";

export const characters = (n: number) => `${n.toLocaleString("en")} characters`;

/** The most text one file or paste can hold, whatever it is used for. */
export function requireLength(text: string, what: string) {
  if (text.length <= materialLimits.characters) return;
  throw new UnprocessableEntityError(
    `${what} can have up to ${characters(materialLimits.characters)}. This one has ${characters(text.length)}.`,
    "too_long",
  );
}
