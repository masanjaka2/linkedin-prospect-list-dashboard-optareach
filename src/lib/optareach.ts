export const OPTAREACH_API_BASE = "https://optareach.com/api/v1";

export class OptaReachError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "OptaReachError";
  }
}

/**
 * The only outbound OptaReach boundary. The workspace key is read at request
 * time on the server, and is never sent to the browser. `fetcher` is injectable
 * so tests can exercise this boundary without credentials or network access.
 */
export async function requestOptaReach(
  path: string,
  init: RequestInit = {},
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const apiKey = process.env.OPTAREACH_API_KEY;
  if (!apiKey) {
    throw new OptaReachError("OptaReach API access is not configured on this server.", 503, "configuration_missing");
  }

  let upstream: Response;
  try {
    upstream = await fetcher(`${OPTAREACH_API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
        "x-api-key": apiKey,
      },
      cache: "no-store",
    });
  } catch {
    throw new OptaReachError("Could not reach the OptaReach API. Please try again.", 502, "upstream_unavailable");
  }

  if (!upstream.ok) {
    let message = `OptaReach returned HTTP ${upstream.status}.`;
    let code: string | undefined;
    try {
      const body: unknown = await upstream.clone().json();
      if (isRecord(body) && isRecord(body.error)) {
        if (typeof body.error.message === "string") message = body.error.message;
        if (typeof body.error.code === "string") code = body.error.code;
      }
    } catch {
      // Some upstream failures may have no JSON body; status remains actionable.
    }
    throw new OptaReachError(message, upstream.status, code);
  }
  return upstream;
}

export function errorResponse(error: unknown): Response {
  const known = error instanceof OptaReachError
    ? error
    : new OptaReachError("An unexpected server error occurred.", 500, "internal_error");
  return Response.json({ error: { code: known.code ?? "request_failed", message: known.message } }, { status: known.status });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
