import { errorResponse, requestOptaReach } from "@/lib/optareach";

export const dynamic = "force-dynamic";
type Context = { params: { leadId: string } };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  try {
    const leadId = encodeURIComponent(params.leadId);
    // This is a status lookup only; it does not queue email discovery.
    const upstream = await requestOptaReach(`/platforms/linkedin/leads/${leadId}/find-email`);
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return errorResponse(error);
  }
}
