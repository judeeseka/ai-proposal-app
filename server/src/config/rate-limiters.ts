/** Counts live in memory, which is correct while the API runs as a single instance. */
export const limits = {
  windowMs: 15 * 60 * 1000,
  // Only failures count, so normal use from one office never locks it out.
  loginPerEmail: 10,
  loginPerIp: 50,
  linkChecks: 50,
  /** Every run counts, because each one costs money. */
  generationsPerUser: 10,
  /** One section costs less than a draft, and there are four to work through. */
  regenerationsPerUser: 30,
  /** Read by the cheaper model, but still paid for. */
  notesPerUser: 20,
  /** Creating a PDF keeps the only instance busy for a moment. */
  pdfsPerUser: 60,
  /** For each visitor address, because clients have no account. */
  pdfsPerClient: 20,
};
