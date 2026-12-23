/** Rows of a CSV file as objects, keyed by lower-case column name. Handles quoted cells and a byte-order mark. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  const [head = [], ...body] = rows.filter((r) => r.some((v) => v.trim()));
  const names = head.map((h) => h.replace(/^\uFEFF/, "").trim().toLowerCase());
  return body.map((r) => Object.fromEntries(names.map((h, i) => [h, (r[i] ?? "").trim()])));
}
