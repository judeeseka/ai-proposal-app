import { captureException, flush } from "@sentry/nextjs";
import { after } from "next/server";
import { backend } from "@/lib/backend";

/** Long enough for the API to wake up. */
export const maxDuration = 120;

type Context = { params: Promise<{ path: string[] }> };

const requestHeaders = ["accept", "content-type", "cookie", "origin", "idempotency-key"];
const responseHeaders = ["content-type", "cache-control", "retry-after", "ratelimit", "ratelimit-policy"];

/**
 * The host writes this header, so visitors can't choose their own address. Proxies append
 * to a list, which makes the last entry the one the host added.
 */
function visitorAddress(request: Request) {
  const header = process.env.CLIENT_IP_HEADER || "x-forwarded-for";
  return request.headers.get(header)?.split(",").at(-1)?.trim();
}

/** Everything Express answers is JSON, a PDF or empty. Anything else came from the host, such as a starting-up page. */
function isFromExpress(response: Response) {
  const type = response.headers.get("content-type");
  return !type || type.startsWith("application/json") || type.startsWith("application/pdf");
}

function fail(error: unknown, status: number, message: string) {
  const referenceId = crypto.randomUUID();
  console.error("API proxy failed", { referenceId, error });
  captureException(error, { tags: { referenceId, failure: "API proxy failed" } });
  after(() => flush(2000));
  return Response.json({ error: message, referenceId }, { status });
}

/** Passes browser requests to Express. Keeping one origin makes the session cookie first-party. */
async function proxy(request: Request, { params }: Context) {
  try {
    const { url, key } = backend();
    const { path } = await params;
    const target = `${url}/${path.map(encodeURIComponent).join("/")}${new URL(request.url).search}`;

    const headers = new Headers({ "X-API-Key": key });
    for (const name of requestHeaders) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const address = visitorAddress(request);
    if (address) headers.set("X-Client-IP", address);

    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
    });

    if (!isFromExpress(response)) {
      await response.body?.cancel();
      const error = new Error(`The host answered for Express with ${response.status}`);
      return fail(error, 503, "The server is starting up. Wait a minute, then try again.");
    }

    const passedOn = new Headers();
    for (const name of responseHeaders) {
      const value = response.headers.get(name);
      if (value) passedOn.set(name, value);
    }
    for (const cookie of response.headers.getSetCookie()) passedOn.append("set-cookie", cookie);
    return new Response(response.body, { status: response.status, headers: passedOn });
  } catch (error) {
    return fail(error, 502, "We couldn't reach the server. Please try again.");
  }
}

export { proxy as DELETE, proxy as GET, proxy as PATCH, proxy as POST, proxy as PUT };
