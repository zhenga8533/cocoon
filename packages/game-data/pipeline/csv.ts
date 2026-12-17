/**
 * Parser for Supercell's CSV data files.
 *
 * Layout: row 1 holds column names, row 2 their types (`String`, `int`, `boolean`), and every row
 * after that is data. A row with a value in the first column starts a new entry; the rows below it
 * with an empty first column are that entry's further levels. Entry-wide values (name text id,
 * size, resource) usually appear only on the entry's first row.
 */

export type Cell = string | number | boolean;
export type CsvRow = Readonly<Record<string, Cell>>;

export interface CsvEntry {
  name: string;
  /** Position among the file's entries, counting from 0. Global ids are built from it. */
  index: number;
  rows: CsvRow[];
}

export interface CsvTable {
  columns: string[];
  types: string[];
  entries: CsvEntry[];
}

/** Splits CSV text into records (RFC 4180: quoted fields, doubled quotes, CRLF or LF). */
export function parseCsvRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  for (; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (quoted) throw new SyntaxError("CSV ends inside a quoted field");
  if (field !== "" || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
}

function convert(raw: string, type: string | undefined, column: string): Cell {
  switch (type?.toLowerCase()) {
    case "int":
      // Some int columns hold `;`-separated lists; keep those as text for the normaliser.
      return /^-?\d+$/.test(raw) ? Number(raw) : raw;
    case "boolean": {
      const lower = raw.toLowerCase();
      if (lower === "true") return true;
      if (lower === "false") return false;
      throw new SyntaxError(`column ${column}: expected a boolean, got "${raw}"`);
    }
    default:
      return raw;
  }
}

export function parseSupercellCsv(text: string): CsvTable {
  const [columns, types, ...data] = parseCsvRecords(text);
  if (!columns || !types) throw new SyntaxError("CSV needs a column row and a type row");

  const entries: CsvEntry[] = [];
  for (const record of data) {
    if (record.every((cell) => cell.trim() === "")) continue;

    const row: Record<string, Cell> = {};
    record.forEach((raw, i) => {
      const value = raw.trim();
      const column = columns[i];
      if (value !== "" && column) row[column] = convert(value, types[i], column);
    });

    const name = record[0]?.trim() ?? "";
    if (name !== "") {
      entries.push({ name, index: entries.length, rows: [row] });
    } else {
      const current = entries.at(-1);
      if (!current) throw new SyntaxError("level row before the first entry");
      current.rows.push(row);
    }
  }
  return { columns, types, entries };
}

/** The first value of `column` across an entry's rows: for entry-wide values. */
export function entryValue(entry: CsvEntry, column: string): Cell | undefined {
  for (const row of entry.rows) {
    const value = row[column];
    if (value !== undefined) return value;
  }
  return undefined;
}
