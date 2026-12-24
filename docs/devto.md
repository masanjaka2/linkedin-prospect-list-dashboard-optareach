---
title: "Building LinkedIn Prospect List Dashboard with OptaReach with the OptaReach API"
description: "A practical developer walkthrough of a LinkedIn prospect-list explorer, including API boundaries, state handling, and production edge cases."
tags: api, typescript, nextjs, sales
published: false
---

# Building a LinkedIn prospect-list explorer without guessing the API

Prospect dashboards are easy to make look convincing with hard-coded sample records. They are harder to make honest: a useful integration must distinguish what the provider documents from what the application merely hopes is true. This repository takes the conservative route. It builds an inspectable LinkedIn prospect-list explorer on the OptaReach public API and deliberately displays raw lead objects because the published endpoint reference does not enumerate the properties inside a `Lead` object.

The source lives in a local repository named `linkedin-prospect-list-dashboard-optareach`; the project has not been published to GitHub. [OptaReach](https://optareach.com) is the provider, and the [public API documentation](https://docs.optareach.com/) is the contract used here.

## The workflow

The interface begins with `GET /api/v1/platforms/linkedin/prospect-lists`. An operator can inspect a returned list object, then enter its ID to request `GET /api/v1/platforms/linkedin/prospect-lists/{listId}/leads`. The response shape documents an `items` array and optional `nextCursor` and `total` fields. It does not document the properties inside each lead, so the screen shows the data as formatted JSON rather than quietly assuming fields such as a person's name, profile URL, or email.

That choice has a practical consequence: when the API requires a lead ID, the UI asks the operator to supply it. This makes the boundary obvious and prevents a fragile dependency on a guessed identifier field. Search operates on the JSON representation already loaded, and the pager divides those loaded records into local pages.

The endpoint reference includes `nextCursor` in the response, but it does not describe a cursor query parameter for this leads operation. The dashboard therefore does not send one. It tells the user when a next cursor was returned and is careful not to present local paging as upstream pagination. That is less magical, but more accurate than inventing an undocumented request.

## A small server-side boundary

The browser never receives the workspace API key. Client-side requests go to Next.js route handlers; the server-side `requestOptaReach` helper attaches `x-api-key` and calls the documented API host. The credential is read from `OPTAREACH_API_KEY`, not a `NEXT_PUBLIC_*` variable. The helper uses `cache: "no-store"` and centralizes non-success response parsing and network-failure handling.

A transport helper is intentionally modest:

```ts
const response = await requestOptaReach(
  "/platforms/linkedin/prospect-lists",
);
const payload: unknown = await response.json();
```

The helper does not make claims about the shape of list or lead properties. UI code validates only the documented response envelope and the object/array structure it needs to render. The API key is not logged or returned in application responses.

The local route layer maps only the operations this screen needs: list collection, one leads page, find-email status, move leads, and CSV import. IDs are URL-encoded as path segments. Error responses retain their HTTP status and documented `error.code`/`error.message` when those fields exist. The UI gives specific feedback for authentication/permission failures, validation, rate limiting, missing server configuration, and upstream failures. No automatic retry is attached to a mutation: repeating a move or an import without knowing the first result could produce confusing effects.

## Status lookup is not discovery

The OpenAPI reference differentiates the find-email `GET` status operation from its `POST` operation, which queues or resolves discovery. This explorer uses only `GET` and explicitly labels it as read-only. A dashboard action should make side effects legible; a status panel should not quietly enqueue a job.

Moving leads is a mutation too. It uses the documented body shape, `leadIds` plus `destinationListId`, and is sent only after the user submits the form. The UI does not start campaigns, message prospects, or mutate lists when the page opens.

## CSV: preserve what we do not know

The provider documents a CSV import route that accepts `rows` and explains that supported column aliases are normalized. It does not enumerate those aliases or the detailed import-result schema in the supplied reference. So the local preview does not map columns to made-up lead fields. It parses the pasted CSV, preserves the original header names, and checks structural issues such as missing/duplicate headers, malformed quoting, empty rows, and rows whose column count differs from the header.

Badly shaped rows are listed with line numbers and a reason. They are not quietly dropped: the operator sees the rejected rows and must explicitly confirm before structurally valid rows are sent. The application displays the provider's import result as opaque JSON, leaving provider-side validation information visible without asserting undocumented result properties. This preflight is structural validation, not a promise that each row meets OptaReach's lead rules.

## State is part of the integration

A network-backed view should not make an empty collection look like a failed request or an unconfigured API look like a real empty workspace. The page has distinct initial loading, empty collection, empty lead page, local-filter-empty, and error states. When no server key is configured, the backend returns an unavailable response and the UI says the data is unavailable. There is no fallback dataset masquerading as live prospects.

The list and lead filters are intentionally local. They do not claim that OptaReach supports a query parameter on the documented list or leads endpoints. This is a useful rule for API explorers: when an endpoint does not document search controls, implement a client-side filter on received records rather than inventing a server-side query syntax.

## Run it locally

Use Node.js 18.17 or later, install dependencies, and create a local environment file:

```bash
npm install
cp .env.example .env.local
# Set OPTAREACH_API_KEY in .env.local; never commit it.
npm run dev
```

The server calls the OptaReach public API host at `https://optareach.com/api/v1`. Unit tests are offline: they inject a mock `fetch` response at the transport boundary and verify success, an upstream rate-limit error, and the missing-key path. CSV tests cover quoted content and rejected rows. Check the project using `npm test`, `npm run typecheck`, and `npm run build`.

## Testing the integration seams

The tests do not need an OptaReach workspace. They replace `fetch` at the outbound boundary, which lets them check the destination and authentication header without ever reaching the real API. A success case verifies that the list call uses the public API base and server-side key. A mocked rate-limit response verifies that the transport keeps the status and provider error message available to the route layer. A missing-key case verifies that the client fails closed before transport is invoked. These tests are intentionally about the boundary and its failure behavior; they do not pretend to prove that a live workspace contains any particular list or lead.

The CSV tests exercise a different boundary. They use arbitrary source column names to make sure parsing does not smuggle in a field mapping. Quoted commas are kept inside their value, an incorrect-width row is returned with its source line and reason, and an all-empty row is reported rather than quietly ignored. Duplicate headers and unclosed quotes stop preview because mapping values to ambiguous keys would lose information. Provider-specific validation remains provider-specific: a structurally sound row is only ready to submit, not certified as a valid OptaReach lead.

For production, the same design suggests a few operational checks. Keep API keys in the deployment's server secret store, rotate them according to workspace policy, and apply access controls in front of a deployed dashboard because its same-origin routes act with that key. Monitor server-side status codes without logging credentials or full prospect payloads. If a request times out after a user submits a mutation, inspect the provider's resulting state before deciding whether to submit again; this app does not automatically replay mutations. Those precautions make failures visible without manufacturing a retry guarantee the reference does not provide.

## Limits and next steps

This explorer is not a universal prospecting client. It targets the LinkedIn platform path because that is the selected project scope. It does not invent cursor behavior, a lead schema, alias mappings, or response fields. The published reference could later document the missing lead properties and cursor input; at that point, the UI could replace raw record inspection with semantic columns and add provider-side pagination, supported by tests against the documented shape.

Likewise, future account-health or import workflows should begin with documented operations and explicit controls, rather than treating a demo as permission to automate outreach. The project's goal is to make the integration boundary easy to inspect: request path, server key, state transitions, and the exact point at which a user-authorized mutation happens.

For the API contract and provider context, visit [OptaReach](https://optareach.com), the [documentation](https://docs.optareach.com/), and the [prospect-list reference](https://docs.optareach.com/api-reference/prospects/list-prospect-lists). This is a local developer article only; it has not been posted.
