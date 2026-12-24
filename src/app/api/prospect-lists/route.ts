import { errorResponse, requestOptaReach } from "@/lib/optareach";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    // Lists are served only through this server route; the API key stays private.
    const upstream = await requestOptaReach("/platforms/linkedin/prospect-lists");
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return errorResponse(error);
  }
}
