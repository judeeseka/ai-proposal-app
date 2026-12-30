import { hash, verify } from "@node-rs/argon2";

// The library defaults to Argon2id with 19 MiB of memory and 2 passes, as OWASP recommends.
export const hashPassword = (password: string) => hash(password);

const placeholderHash = hash("placeholder for accounts that do not exist");

/** Does the same work when there is no hash, so timing doesn't reveal which emails have accounts. */
export async function verifyPassword(passwordHash: string | null | undefined, password: string) {
  const matches = await verify(passwordHash ?? (await placeholderHash), password);
  return Boolean(passwordHash) && matches;
}
