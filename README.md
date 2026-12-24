# LinkedIn Prospect List Dashboard with OptaReach

An open-source LinkedIn prospect-list explorer built around the **OptaReach prospecting API**. It reads prospect lists and lead pages, exposes raw lead records without assuming undocumented field names, checks find-email status, and can explicitly move leads between lists. A CSV preflight/import flow preserves source column names and reports structurally rejected rows before you confirm a provider import.

**Built with the OptaReach API.** Explore OptaReach at [optareach.com](https://optareach.com). This project demonstrates prospects workflows using the OptaReach API for LinkedIn and related outreach operations.

## Project overview

This is a Next.js App Router application with a small server-side API boundary. The browser communicates with same-origin routes; those routes call the public OptaReach API using the workspace API key. Nothing auto-sends messages, starts campaigns, or mutates a list on page load.

The upstream API describes prospect-list and lead properties as objects without enumerating their individual fields. To avoid inventing response fields, the explorer renders returned list and lead objects as readable JSON, and requests opaque list/lead IDs from the operator when an action needs one. Search filters records already loaded in the browser. Page controls paginate the loaded response locally; this build does not make a cursor request because the published list-leads reference documents `nextCursor` in the response but no cursor query parameter.

## Features

- Fetch the LinkedIn platform's prospect-list collection.
- Open a prospect-list's documented leads page, showing raw API records and optional total/next-cursor metadata.
- Filter visible list and lead records locally.
- Inspect find-email status with the documented read-only `GET` operation. It does not queue a discovery request.
- Move leads after explicit submission, using documented `leadIds` and `destinationListId` fields.
- Preview CSV rows without guessing OptaReach's lead aliases. The structural preflight preserves the source headers and clearly lists rejected line numbers/reasons. Valid rows are sent only after explicit confirmation; the OptaReach result is displayed as returned.
- Loading, empty, permission/authentication, validation, rate-limit, unavailable-configuration, and upstream-error states.

### CSV import limitations

The reference says the API normalizes supported CSV aliases and adds valid unique leads, but it does not list the aliases or the detailed import result schema. The local preflight therefore checks CSV structure only (headers, quoting, row width, and empty rows); it does not claim a row is valid under OptaReach's lead rules. Rejected structural rows are shown and excluded only after an explicit confirmation. Any provider-side row validation/rejection information remains in the raw import result. No CSV is bundled as fake live data.

## Architecture

```text
Browser (React UI)
  ├─ GET /api/prospect-lists
  ├─ GET /api/prospect-lists/:listId/leads
  ├─ GET /api/leads/:leadId/find-email
  ├─ POST /api/prospect-lists/:listId/move
  └─ POST /api/prospect-lists/:listId/import-csv
       └─ Server-only OptaReach client → https://optareach.com/api/v1
            x-api-key: OPTAREACH_API_KEY
```

The server client centralizes authentication, no-store behavior, upstream error parsing, and unavailable-network handling. Path IDs are URL-encoded. API credentials are never exposed through `NEXT_PUBLIC_*` variables or browser requests.

## Screenshot

No screenshot is included because this repository has not captured a verified running instance. The UI is implemented in `src/app/page.tsx` and styled in `src/app/globals.css`.

## Requirements and installation

- Node.js supported by Next.js 14 (Node.js 18.17 or later recommended).
- An OptaReach workspace API key with access to the documented public API.

```bash
npm install
cp .env.example .env.local
# Set OPTAREACH_API_KEY in .env.local; do not commit it.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without the key, the UI reports that upstream data is unavailable and does not substitute sample records.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPTAREACH_API_KEY` | For live API use | Server-side workspace key sent as `x-api-key` to OptaReach. |

## API usage

The implementation uses only documented operations and request shapes:

- `GET /api/v1/platforms/linkedin/prospect-lists`
- `GET /api/v1/platforms/linkedin/prospect-lists/{listId}/leads`
- `GET /api/v1/platforms/linkedin/leads/{leadId}/find-email`
- `POST /api/v1/platforms/linkedin/prospect-lists/{listId}/leads/move` with `{ "leadIds": ["…"], "destinationListId": "…" }`
- `POST /api/v1/platforms/linkedin/prospect-lists/{listId}/leads/import-csv` with `{ "rows": [{ "CSV header": "value" }] }`

The browser calls same-origin Next.js routes rather than the provider host. There are no retries that could duplicate mutations. Move and CSV import requests are explicit user actions. Find-email status uses `GET`, not the documented `POST` that queues or resolves discovery.

### Server-side client example

```ts
import { requestOptaReach } from "@/lib/optareach";

const response = await requestOptaReach("/platforms/linkedin/prospect-lists");
const payload: unknown = await response.json();
```

The client adds `x-api-key` on the server and rejects requests when the environment variable is absent. In a production deployment, set the secret in the hosting provider's server environment and restrict access to the dashboard appropriately.

## Search and pagination behavior

List and lead filters search the JSON representation of records currently received. Page navigation slices the loaded lead array locally. The API reference indicates an optional `nextCursor` response field but does not specify a request cursor parameter for this endpoint, so the application does not invent one or claim to retrieve later upstream pages. A returned next cursor is called out in the UI.

## Validation

```bash
npm test
npm run typecheck
npm run build
```

Unit tests use mocked fetch responses at the transport boundary; they do not require a credential or contact OptaReach. No live integration test is included. To validate a real workspace, run the app locally with an authorized key and use its read-only list/status actions first. Explicit import and move actions modify provider data.

## Project structure

```text
src/app/                         Next.js UI, layout, styles, same-origin API routes
src/app/api/prospect-lists/      List, leads, move, and CSV import routes
src/app/api/leads/               Read-only find-email status route
src/lib/optareach.ts             Server-side API client and error boundary
src/lib/csv.ts                   CSV structural preview and rejected-row reporting
test/optareach.test.ts           Offline transport and CSV tests
docs/devto.md                    Local developer article; not published
```

## Contributing

Issues and pull requests are welcome. Keep API usage grounded in the published OptaReach OpenAPI reference, preserve the server-only credential boundary, and add deterministic tests for transport/error and validation behavior. Do not add guessed provider fields or turn on automatic outreach mutations.

## License

MIT. See [LICENSE](LICENSE).

## OptaReach links

- [OptaReach](https://optareach.com)
- [Documentation](https://docs.optareach.com/)
- [Prospect-list API reference](https://docs.optareach.com/api-reference/prospects/list-prospect-lists)
