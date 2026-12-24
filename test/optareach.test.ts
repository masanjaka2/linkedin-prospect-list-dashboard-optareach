import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { OptaReachError, requestOptaReach } from "../src/lib/optareach";
import { previewCsv } from "../src/lib/csv";

const originalKey = process.env.OPTAREACH_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.OPTAREACH_API_KEY;
  else process.env.OPTAREACH_API_KEY = originalKey;
});

describe("OptaReach transport boundary", () => {
  it("calls the documented API host with the server API-key header", async () => {
    process.env.OPTAREACH_API_KEY = "unit-test-key";
    let capturedUrl = "";
    let capturedHeaders: Headers | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedHeaders = new Headers(init?.headers);
      return Response.json({ data: [] });
    };
    const response = await requestOptaReach("/platforms/linkedin/prospect-lists", {}, fetcher);
    assert.equal(response.status, 200);
    assert.equal(capturedUrl, "https://optareach.com/api/v1/platforms/linkedin/prospect-lists");
    assert.equal(capturedHeaders?.get("x-api-key"), "unit-test-key");
    assert.equal(capturedHeaders?.get("accept"), "application/json");
  });

  it("preserves documented upstream error status and message", async () => {
    process.env.OPTAREACH_API_KEY = "unit-test-key";
    const fetcher: typeof fetch = async () => Response.json({ error: { code: "rate_limited", message: "Please retry later." } }, { status: 429 });
    await assert.rejects(requestOptaReach("/platforms/linkedin/prospect-lists", {}, fetcher), (error: unknown) => {
      assert.ok(error instanceof OptaReachError);
      assert.equal(error.status, 429);
      assert.equal(error.code, "rate_limited");
      assert.equal(error.message, "Please retry later.");
      return true;
    });
  });

  it("fails closed when server credentials are absent", async () => {
    delete process.env.OPTAREACH_API_KEY;
    let called = false;
    const fetcher: typeof fetch = async () => { called = true; return Response.json({ data: [] }); };
    await assert.rejects(requestOptaReach("/platforms/linkedin/prospect-lists", {}, fetcher), (error: unknown) => error instanceof OptaReachError && error.status === 503);
    assert.equal(called, false);
  });
});

describe("CSV preflight validation", () => {
  it("preserves arbitrary source headers, parses quoted commas, and reports invalid rows", () => {
    const preview = previewCsv('Full name,Profile URL\n"Lee, Jordan",https://example.test/profile\nIncomplete\n,');
    assert.deepEqual(preview.headers, ["Full name", "Profile URL"]);
    assert.deepEqual(preview.rows, [{ "Full name": "Lee, Jordan", "Profile URL": "https://example.test/profile" }]);
    assert.equal(preview.rejected.length, 2);
    assert.match(preview.rejected[0].reason, /Expected 2 columns/);
    assert.match(preview.rejected[1].reason, /Empty row/);
  });

  it("rejects ambiguous headers and malformed quoted values", () => {
    assert.throws(() => previewCsv("Name,Name\na,b"), /must be unique/);
    assert.throws(() => previewCsv('Name\n"unclosed'), /Unclosed quoted value/);
  });
});
