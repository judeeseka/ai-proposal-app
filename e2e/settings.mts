/** Different ports from development, so both can run at once. */
export const APP_PORT = 3100;
export const SERVER_PORT = 4100;
export const CONTROL_PORT = 4101;
export const DB_PORT = 4102;

export const APP_URL = `http://localhost:${APP_PORT}`;
export const API_KEY = "browser-test-key-that-is-long-enough";
export const PASSWORD = "correct horse battery";

/** Reports are caught in the browser, and this address doesn't exist. */
export const SENTRY_DSN = "https://key@sentry.invalid/1";

export const people = {
  approver: { name: "Ada Approver", email: "ada@koya.example", role: "approver" },
  bola: { name: "Bola Approver", email: "bola@koya.example", role: "approver" },
  sam: { name: "Sam Seller", email: "sam@koya.example", role: "salesperson" },
  tolu: { name: "Tolu Seller", email: "tolu@koya.example", role: "salesperson" },
  uche: { name: "Uche Seller", email: "uche@koya.example", role: "salesperson" },
} as const;
