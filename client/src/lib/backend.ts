import "server-only";

/** Where Express is and the key it expects. Read per request, and never sent to the browser. */
export function backend() {
  const { API_URL, API_KEY } = process.env;
  if (!API_URL || !API_KEY) throw new Error("Set API_URL and API_KEY for the Next.js server.");
  return { url: `${API_URL.replace(/\/+$/, "")}/api`, key: API_KEY };
}
