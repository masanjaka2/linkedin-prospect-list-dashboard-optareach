import { errorResponse, isRecord, OptaReachError, requestOptaReach } from "@/lib/optareach";

export const dynamic = "force-dynamic";
type Context = { params: { listId: string } };

export async function POST(request: Request, { params }: Context): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(new OptaReachError("Request body must be valid JSON.", 400, "invalid_json"));
  }
  if (!isRecord(body) || !Array.isArray(body.leadIds) || body.leadIds.some((id) => typeof id !== "string" || !id.trim()) || typeof body.destinationListId !== "string" || !body.destinationListId.trim()) {
    return errorResponse(new OptaReachError("Provide leadIds as an array of non-empty IDs and a destinationListId.", 422, "validation_error"));
  }
  try {
    // A move is issued only after the user explicitly submits this request.
    const upstream = await requestOptaReach(`/platforms/linkedin/prospect-lists/${encodeURIComponent(params.listId)}/leads/move`, {
      method: "POST",
      body: JSON.stringify({ leadIds: body.leadIds, destinationListId: body.destinationListId }),
    });
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return errorResponse(error);
  }
}
