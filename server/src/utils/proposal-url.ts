import { env } from "../config/env.js";

/** For staff. The page asks for a sign-in, so the link carries no token. */
export const proposalUrl = (id: string) => `${env.APP_URL}/dashboard/proposals/${id}`;
