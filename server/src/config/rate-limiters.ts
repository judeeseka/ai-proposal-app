/** Counts live in memory, which is correct while the API runs as a single instance. */
export const limits = {
  windowMs: 15 * 60 * 1000,
  loginPerEmail: 10,
  loginPerIp: 50,
  linksPerIp: 50,
};
