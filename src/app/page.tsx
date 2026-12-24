"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { previewCsv, type CsvPreview } from "@/lib/csv";

type JsonRecord = Record<string, unknown>;
type ApiErrorBody = { error?: { message?: string; code?: string } };

class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function requestJson(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  } catch {
    throw new RequestError("The dashboard could not reach its server route. Check your connection and retry.", 0);
  }
  let body: unknown;
  try { body = await response.json(); }
  catch { throw new RequestError("The server returned an unreadable response.", response.status); }
  if (!response.ok) {
    const error = body && typeof body === "object" ? (body as ApiErrorBody).error : undefined;
    throw new RequestError(error?.message || `Request failed (HTTP ${response.status}).`, response.status);
  }
  return body;
}

function getErrorLabel(error: unknown): string {
  if (!(error instanceof RequestError)) return error instanceof Error ? error.message : "Unexpected error.";
  if (error.status === 0) return error.message;
  if (error.status === 401 || error.status === 403) return `Permission or authentication error: ${error.message}`;
  if (error.status === 422 || error.status === 400) return `Validation error: ${error.message}`;
  if (error.status === 429) return `Rate limited by OptaReach: ${error.message} Wait before trying again.`;
  if (error.status === 503) return `Data unavailable: ${error.message}`;
  if (error.status >= 500) return `OptaReach service error: ${error.message}`;
  return error.message;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function dataFrom(value: unknown): unknown {
  if (!isRecord(value) || !("data" in value)) throw new Error("The API response did not include the documented data envelope.");
  return value.data;
}

function pretty(value: unknown): string { return JSON.stringify(value, null, 2) ?? String(value); }

export default function Home() {
  const [lists, setLists] = useState<JsonRecord[]>([]);
  const [listsLoading, setListsLoading] = useState(true);
  const [listsError, setListsError] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [listId, setListId] = useState("");
  const [loadedListId, setLoadedListId] = useState("");
  const [leads, setLeads] = useState<JsonRecord[]>([]);
  const [total, setTotal] = useState<number | undefined>();
  const [hasNextCursor, setHasNextCursor] = useState(false);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsError, setLeadsError] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const [localPage, setLocalPage] = useState(0);
  const [emailLeadId, setEmailLeadId] = useState("");
  const [emailResult, setEmailResult] = useState<unknown>(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [moveIds, setMoveIds] = useState("");
  const [destinationListId, setDestinationListId] = useState("");
  const [moveResult, setMoveResult] = useState<unknown>(null);
  const [moveError, setMoveError] = useState("");
  const [moving, setMoving] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvPreview, setCsvPreview] = useState<CsvPreview | null>(null);
  const [csvError, setCsvError] = useState("");
  const [csvAcknowledged, setCsvAcknowledged] = useState(false);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvImportResult, setCsvImportResult] = useState<unknown>(null);
  const [csvImportError, setCsvImportError] = useState("");

  async function loadLists() {
    setListsLoading(true); setListsError("");
    try {
      const data = dataFrom(await requestJson("/api/prospect-lists"));
      if (!Array.isArray(data) || data.some((item) => !isRecord(item))) throw new Error("Expected the documented prospect-list array.");
      setLists(data as JsonRecord[]);
    } catch (error) { setListsError(getErrorLabel(error)); }
    finally { setListsLoading(false); }
  }

  useEffect(() => { void loadLists(); }, []);

  async function loadLeads(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requestedId = listId.trim();
    if (!requestedId) return;
    setLeadsLoading(true); setLeadsError(""); setLeads([]); setLoadedListId(""); setLocalPage(0);
    try {
      const data = dataFrom(await requestJson(`/api/prospect-lists/${encodeURIComponent(requestedId)}/leads`));
      if (!isRecord(data) || !Array.isArray(data.items) || data.items.some((item) => !isRecord(item))) {
        throw new Error("Expected the documented leads page with an items array.");
      }
      setLeads(data.items as JsonRecord[]);
      setTotal(typeof data.total === "number" ? data.total : undefined);
      setHasNextCursor("nextCursor" in data && data.nextCursor !== undefined && data.nextCursor !== null);
      setLoadedListId(requestedId);
    } catch (error) { setLeadsError(getErrorLabel(error)); }
    finally { setLeadsLoading(false); }
  }

  const visibleLists = useMemo(() => {
    const query = listSearch.trim().toLowerCase();
    return lists.map((item, index) => ({ item, index })).filter(({ item }) => !query || pretty(item).toLowerCase().includes(query));
  }, [lists, listSearch]);

  const filteredLeads = useMemo(() => {
    const query = leadSearch.trim().toLowerCase();
    return leads.filter((lead) => !query || pretty(lead).toLowerCase().includes(query));
  }, [leads, leadSearch]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredLeads.length / pageSize));
  const pageLeads = filteredLeads.slice(localPage * pageSize, (localPage + 1) * pageSize);

  async function lookupEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = emailLeadId.trim();
    if (!id) return;
    setEmailLoading(true); setEmailError(""); setEmailResult(null);
    try { setEmailResult(dataFrom(await requestJson(`/api/leads/${encodeURIComponent(id)}/find-email`))); }
    catch (error) { setEmailError(getErrorLabel(error)); }
    finally { setEmailLoading(false); }
  }

  async function moveLeads(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!loadedListId) return;
    const ids = moveIds.split(/[\n,]/).map((id) => id.trim()).filter(Boolean);
    if (!ids.length || !destinationListId.trim()) { setMoveError("Enter one or more lead IDs and a destination list ID."); return; }
    setMoving(true); setMoveError(""); setMoveResult(null);
    try {
      setMoveResult(dataFrom(await requestJson(`/api/prospect-lists/${encodeURIComponent(loadedListId)}/move`, {
        method: "POST", body: JSON.stringify({ leadIds: ids, destinationListId: destinationListId.trim() }),
      })));
    } catch (error) { setMoveError(getErrorLabel(error)); }
    finally { setMoving(false); }
  }

  function prepareCsv(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setCsvError(""); setCsvImportError(""); setCsvImportResult(null); setCsvAcknowledged(false);
    try { setCsvPreview(previewCsv(csvText)); }
    catch (error) { setCsvPreview(null); setCsvError(error instanceof Error ? error.message : "Could not read CSV input."); }
  }

  async function importCsvRows() {
    if (!loadedListId || !csvPreview || (csvPreview.rejected.length > 0 && !csvAcknowledged)) return;
    setCsvImporting(true); setCsvImportError(""); setCsvImportResult(null);
    try {
      setCsvImportResult(dataFrom(await requestJson(`/api/prospect-lists/${encodeURIComponent(loadedListId)}/import-csv`, {
        method: "POST", body: JSON.stringify({ rows: csvPreview.rows }),
      })));
    } catch (error) { setCsvImportError(getErrorLabel(error)); }
    finally { setCsvImporting(false); }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="OptaReach prospect explorer home"><span className="brand-mark">O</span><span>OptaReach <b>Prospects</b></span></a>
        <div className="top-note"><span className="status-dot" /> LinkedIn workspace API</div>
      </header>
      <section className="hero" id="top">
        <div className="eyebrow">PROSPECT WORKSPACE / LINKEDIN</div>
        <h1>Prospect lists, <span>in focus.</span></h1>
        <p>Explore imported and discovered lead records with a transparent, server-side OptaReach API connection.</p>
        <div className="hero-foot"><span className="api-chip">GET · prospect-lists</span><span>Built with the OptaReach API</span></div>
      </section>

      <div className="dashboard-grid">
        <section className="panel lists-panel">
          <div className="panel-heading"><div><div className="eyebrow">YOUR DATA</div><h2>Prospect lists</h2></div><button className="icon-button" aria-label="Refresh prospect lists" onClick={() => void loadLists()} disabled={listsLoading}>↻</button></div>
          <label className="field-label" htmlFor="list-search">Search returned list records</label>
          <div className="searchbox"><span>⌕</span><input id="list-search" value={listSearch} onChange={(event) => setListSearch(event.target.value)} placeholder="Search list data…" /></div>
          {listsLoading ? <div className="state loading"><span className="spinner" />Loading prospect lists…</div> : null}
          {!listsLoading && listsError ? <div className="state error"><strong>Lists unavailable</strong><span>{listsError}</span><button className="text-button" onClick={() => void loadLists()}>Retry request</button></div> : null}
          {!listsLoading && !listsError && lists.length === 0 ? <div className="state empty"><strong>No prospect lists returned</strong><span>This workspace currently has no visible lists, or the API returned an empty collection.</span></div> : null}
          {!listsLoading && !listsError && lists.length > 0 && visibleLists.length === 0 ? <div className="state empty"><strong>No matching lists</strong><span>Try a different search.</span></div> : null}
          <div className="list-stack">
            {visibleLists.map(({ item, index }) => <details className="list-record" key={index}><summary><span className="list-glyph">▤</span><span>List record {index + 1}</span><span className="chevron">⌄</span></summary><pre>{pretty(item)}</pre></details>)}
          </div>
          <p className="footnote">List objects are shown as returned. The public reference does not specify their individual property names, so no fields are assumed.</p>
        </section>

        <section className="panel leads-panel">
          <div className="panel-heading"><div><div className="eyebrow">LIST CONTENTS</div><h2>LinkedIn leads</h2></div><span className="count-badge">{loadedListId ? `${total ?? leads.length} ${total === 1 || (!total && leads.length === 1) ? "record" : "records"}` : "—"}</span></div>
          <form className="inline-form" onSubmit={loadLeads}>
            <label className="visually-hidden" htmlFor="list-id">OptaReach prospect list ID</label><input id="list-id" value={listId} onChange={(event) => setListId(event.target.value)} placeholder="Enter a prospect list ID" required />
            <button className="primary-button" disabled={leadsLoading}>{leadsLoading ? "Loading…" : "Open list"}</button>
          </form>
          {leadsLoading ? <div className="state loading"><span className="spinner" />Loading lead page…</div> : null}
          {!leadsLoading && leadsError ? <div className="state error"><strong>Could not load leads</strong><span>{leadsError}</span></div> : null}
          {!leadsLoading && !leadsError && !loadedListId ? <div className="state empty large-empty"><div className="empty-icon">↳</div><strong>Choose a list to inspect</strong><span>Enter its OptaReach list ID to retrieve the documented leads page.</span></div> : null}
          {!leadsLoading && !leadsError && loadedListId && leads.length === 0 ? <div className="state empty large-empty"><div className="empty-icon">＋</div><strong>This page has no leads</strong><span>The selected prospect list returned an empty items array.</span></div> : null}
          {!leadsLoading && !leadsError && leads.length > 0 ? <>
            <div className="lead-toolbar"><div className="searchbox"><span>⌕</span><input aria-label="Search lead records" value={leadSearch} onChange={(event) => { setLeadSearch(event.target.value); setLocalPage(0); }} placeholder="Filter loaded lead records…" /></div><span className="subtle">{filteredLeads.length} shown</span></div>
            <div className="lead-records">{pageLeads.map((lead, index) => <details className="lead-record" key={`${localPage}-${index}`}><summary><span className="avatar">{String(localPage * pageSize + index + 1).padStart(2, "0")}</span><span>Lead record {localPage * pageSize + index + 1}</span><span className="chevron">⌄</span></summary><pre>{pretty(lead)}</pre></details>)}</div>
            {filteredLeads.length === 0 ? <div className="state empty"><strong>No matching leads</strong><span>Clear or change the local filter.</span></div> : null}
            <div className="pagination"><span>Local page {localPage + 1} of {pageCount}</span><div><button onClick={() => setLocalPage((page) => Math.max(0, page - 1))} disabled={localPage === 0}>← Previous</button><button onClick={() => setLocalPage((page) => Math.min(pageCount - 1, page + 1))} disabled={localPage >= pageCount - 1}>Next →</button></div></div>
            {hasNextCursor ? <p className="footnote cursor-note">OptaReach returned a nextCursor. The published endpoint reference does not document a request cursor parameter; this view only paginates records already loaded.</p> : null}
          </> : null}
        </section>
      </div>

      <div className="action-grid">
        <section className="panel action-panel">
          <div className="eyebrow">EMAIL DISCOVERY</div><h2>Find-email status</h2><p>Look up the current status by a lead ID. This is a read-only status request; it does not queue discovery.</p>
          <form className="action-form" onSubmit={lookupEmail}><label htmlFor="email-lead-id">Lead ID</label><div className="inline-form"><input id="email-lead-id" value={emailLeadId} onChange={(event) => setEmailLeadId(event.target.value)} placeholder="Enter a lead ID" required /><button className="secondary-button" disabled={emailLoading}>{emailLoading ? "Checking…" : "Check status"}</button></div></form>
          {emailError ? <div className="inline-error">{emailError}</div> : null}{emailResult !== null ? <div className="result-box"><span className="eyebrow">API RESPONSE DATA</span><pre>{pretty(emailResult)}</pre></div> : null}
        </section>
        <section className="panel action-panel">
          <div className="eyebrow">LIST MANAGEMENT</div><h2>Move leads</h2><p>Submit an explicit move using lead IDs and a destination list ID. No records are changed automatically.</p>
          <form className="action-form" onSubmit={moveLeads}><label htmlFor="move-ids">Lead IDs <span>(comma or line separated)</span></label><textarea id="move-ids" value={moveIds} onChange={(event) => setMoveIds(event.target.value)} placeholder="Paste lead IDs" rows={2} required /><label htmlFor="destination-id">Destination list ID</label><div className="inline-form"><input id="destination-id" value={destinationListId} onChange={(event) => setDestinationListId(event.target.value)} placeholder="Enter destination list ID" required /><button className="secondary-button" disabled={moving || !loadedListId}>{moving ? "Moving…" : "Move leads"}</button></div><small>{loadedListId ? `Source list: ${loadedListId}` : "Open a source list above before submitting a move."}</small></form>
          {moveError ? <div className="inline-error">{moveError}</div> : null}{moveResult !== null ? <div className="result-box"><span className="eyebrow">MOVE RESPONSE DATA</span><pre>{pretty(moveResult)}</pre></div> : null}
        </section>
      </div>
      <section className="panel action-panel import-panel">
        <div className="eyebrow">CSV IMPORT</div><h2>Validate rows before import</h2>
        <p>Paste CSV to preview structural checks. Original headers are preserved; this tool does not guess which fields OptaReach accepts. Open a source list above before importing.</p>
        <form className="action-form" onSubmit={prepareCsv}>
          <label htmlFor="csv-data">CSV content</label>
          <textarea id="csv-data" className="csv-textarea" value={csvText} onChange={(event) => { setCsvText(event.target.value); setCsvPreview(null); setCsvImportResult(null); }} placeholder="Paste a header row and lead rows…" rows={5} required />
          <button className="secondary-button preview-button" type="submit">Preview CSV rows</button>
        </form>
        {csvError ? <div className="inline-error">{csvError}</div> : null}
        {csvPreview ? <div className="csv-preview">
          <div className="preview-summary"><strong>{csvPreview.rows.length} structurally valid row(s)</strong><span>{csvPreview.rejected.length} rejected row(s)</span></div>
          {csvPreview.rejected.length > 0 ? <>
            <p className="rejection-note">These rows are excluded from the import request. Review every row; explicitly confirm below to proceed with the remaining rows.</p>
            <ul className="rejected-rows">{csvPreview.rejected.map((row, index) => <li key={`${row.line}-${index}`}><b>Line {row.line}:</b> {row.reason} <code>{row.raw || "(blank)"}</code></li>)}</ul>
          </> : <p className="rejection-note">No structural row issues found. OptaReach may still validate lead content or duplicates when processing the import.</p>}
          {csvPreview.rejected.length > 0 ? <label className="confirm-check"><input type="checkbox" checked={csvAcknowledged} onChange={(event) => setCsvAcknowledged(event.target.checked)} /> I reviewed the rejected rows and choose to import only the listed valid rows.</label> : null}
          <button className="primary-button import-button" onClick={() => void importCsvRows()} disabled={!loadedListId || !csvPreview.rows.length || (csvPreview.rejected.length > 0 && !csvAcknowledged) || csvImporting}>{csvImporting ? "Importing…" : `Import ${csvPreview.rows.length} valid row(s)`}</button>
          {!loadedListId ? <small>Open the destination prospect list above to enable import.</small> : null}
        </div> : null}
        {csvImportError ? <div className="inline-error">{csvImportError}</div> : null}
        {csvImportResult !== null ? <div className="result-box"><span className="eyebrow">OPTAREACH IMPORT RESULT · RAW DATA</span><pre>{pretty(csvImportResult)}</pre></div> : null}
      </section>
      <footer><span>OptaReach prospect list explorer</span><span>Workspace data is fetched on demand · API key remains server-side</span></footer>
    </main>
  );
}
