export type RejectedCsvRow = { line: number; reason: string; raw: string };
export type CsvPreview = { headers: string[]; rows: Record<string, string>[]; rejected: RejectedCsvRow[] };

/** Parse user-supplied CSV without guessing OptaReach lead field names/aliases. */
export function previewCsv(input: string): CsvPreview {
  const table: { cells: string[]; line: number; raw: string }[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let afterQuote = false;
  let line = 1;
  let rowLine = 1;
  let raw = "";
  const pushField = () => { cells.push(field); field = ""; afterQuote = false; };
  const pushRow = () => {
    pushField();
    table.push({ cells, line: rowLine, raw });
    cells = []; raw = ""; rowLine = line + 1;
  };

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    raw += char;
    if (inQuotes) {
      if (char === '"' && input[i + 1] === '"') { field += '"'; raw += input[i + 1]; i += 1; }
      else if (char === '"') { inQuotes = false; afterQuote = true; }
      else { field += char; if (char === "\n") line += 1; }
      continue;
    }
    if (char === '"') {
      if (field.length !== 0 || afterQuote) throw new Error(`Malformed quote at line ${line}.`);
      inQuotes = true;
    } else if (char === ",") pushField();
    else if (char === "\n") { line += 1; pushRow(); }
    else if (char === "\r") {
      if (input[i + 1] === "\n") { raw += "\n"; i += 1; }
      line += 1; pushRow();
    } else {
      if (afterQuote && char.trim() !== "") throw new Error(`Unexpected content after a quoted value at line ${line}.`);
      if (!afterQuote) field += char;
    }
  }
  if (inQuotes) throw new Error(`Unclosed quoted value beginning on or before line ${rowLine}.`);
  if (cells.length > 0 || field.length > 0 || raw.length > 0) pushRow();
  while (table.length && table[table.length - 1].raw.trim() === "") table.pop();
  if (table.length < 2) throw new Error("Include a header row and at least one lead row.");

  const headers = table[0].cells.map((header) => header.trim());
  if (headers.some((header) => !header)) throw new Error("Every CSV column must have a non-empty header.");
  if (new Set(headers).size !== headers.length) throw new Error("CSV column headers must be unique.");
  const rows: Record<string, string>[] = [];
  const rejected: RejectedCsvRow[] = [];
  for (const record of table.slice(1)) {
    if (record.cells.length !== headers.length) {
      rejected.push({ line: record.line, reason: `Expected ${headers.length} columns; found ${record.cells.length}.`, raw: record.raw.trim() });
    } else if (record.cells.every((cell) => cell.trim() === "")) {
      rejected.push({ line: record.line, reason: "Empty row.", raw: record.raw.trim() });
    } else {
      rows.push(Object.fromEntries(headers.map((header, index) => [header, record.cells[index]])));
    }
  }
  return { headers, rows, rejected };
}
