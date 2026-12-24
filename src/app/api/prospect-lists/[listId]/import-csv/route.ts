import { errorResponse, isRecord, OptaReachError, requestOptaReach } from "@/lib/optareach";

export const dynamic = "force-dynamic";
type Context = { params: { listId: string } };

export async function POST(request: Request, { params }: Context): Promise<Response> {
  let body: unknown;
  try { body = await request.json(); }
  catch { return errorResponse(new OptaReachError("Request body must be valid JSON.", 400, "invalid_json")); }
  if (!isRecord(body) || !Array.isArray(body.rows) || body.rows.some((row) => !isRecord(row))) {
    return errorResponse(new OptaReachError("Provide rows as an array of CSV-normalized objects.", 422, "validation_error"));
  }
  try {
    // The documented CSV import accepts parsed rows; OptaReach normalizes supported aliases.
    const upstream = await requestOptaReach(`/platforms/linkedin/prospect-lists/${encodeURIComponent(params.listId)}/leads/import-csv`, {
      method: "POST",
      body: JSON.stringify({ rows: body.rows }),
    });
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": "application/json" } });
  } catch (error) { return errorResponse(error); }
}
