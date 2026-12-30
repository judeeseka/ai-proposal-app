/** Counts live in memory, which is correct while the API runs as a single instance. */
export const limits = {
  windowMs: 15 * 60 * 1000,
  // Only failures count, so normal use from one office never locks it out.
  loginPerEmail: 10,
  loginPerIp: 50,
  linkChecks: 50,
  /** Every run counts, because each one costs money. */
  generationsPerUser: 10,
};
