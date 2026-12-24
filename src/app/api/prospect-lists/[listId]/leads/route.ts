import { errorResponse, requestOptaReach } from "@/lib/optareach";

export const dynamic = "force-dynamic";

type Context = { params: { listId: string } };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  try {
    const listId = encodeURIComponent(params.listId);
    // The documented list-leads operation exposes one response page. The API
    // reference does not document a cursor request parameter, so none is sent.
    const upstream = await requestOptaReach(`/platforms/linkedin/prospect-lists/${listId}/leads`);
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return errorResponse(error);
  }
}
