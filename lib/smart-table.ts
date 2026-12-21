import { wikiPattern } from "./note-links";
import {
  columnName,
  reference,
  sheetName,
  sheetPrefix,
} from "./table-formulas";

const maxCells = 20000;
// Keep the type in the heading, even when every checkbox is unchecked.
const checkboxMarker = "<!-- backtick-checkbox -->";
export type TableData = {
  rows: string[][];
  separators: string[];
  checkboxes: boolean[];
};

export function canCheckColumn(table: TableData, col: number) {
  return table.rows.every(
    (row, r) => r === 0 || row[col] === "" || row[col] === "x",
  );
}

export function toggleCheckboxColumn(table: TableData, col: number): TableData {
  if (!table.checkboxes[col] && !canCheckColumn(table, col)) return table;
  return {
    ...table,
    checkboxes: table.checkboxes.map((checked, c) =>
      c === col ? !checked : checked,
    ),
  };
}

export function setChecked(
  table: TableData,
  row: number,
  col: number,
  checked: boolean,
): TableData {
  if (
    !table.checkboxes[col] ||
    row === 0 ||
    !["", "x"].includes(table.rows[row]?.[col])
  )
    return table;
  const rows = table.rows.slice();
  rows[row] = rows[row].slice();
  rows[row][col] = checked ? "x" : "";
  return { ...table, rows };
}

function splitRow(line: string) {
  const cells = line
    .trim()
    .replace(wikiPattern, (link) => link.replace(/(?<!\\)\|/g, "\\|"))
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/);
  return cells.map((value) => value.trim().replaceAll("\\|", "|"));
}

export function parseTable(source: string): TableData | null {
  const [header, divider, ...body] = source.split("\n");
  if (!divider) return null;
  const separators = splitRow(divider);
  if (!separators.every((s) => /^:?-+:?$/.test(s))) return null;
  const rows = [header, ...body].map(splitRow);
  const width = rows.reduce(
    (n, row) => Math.max(n, row.length),
    separators.length,
  );
  if (width * rows.length > maxCells) return null;
  while (separators.length < width) separators.push("---");
  for (const row of rows) while (row.length < width) row.push("");
  const checkboxes = rows[0].map((title, col) => {
    if (!title.endsWith(checkboxMarker)) return false;
    rows[0][col] = title.slice(0, -checkboxMarker.length).trimEnd();
    return true;
  });
  return { rows, separators, checkboxes };
}

// Keep untouched lines byte-for-byte, including Markdown padding and wiki links.
export function serializeTable(
  { rows, separators, checkboxes }: TableData,
  source?: string,
) {
  const original = source?.split("\n");
  const header = rows[0].map((title, col) =>
    checkboxes[col]
      ? [title.trim(), checkboxMarker].filter(Boolean).join(" ")
      : title,
  );
  return [header, separators, ...rows.slice(1)]
    .map((row, index) => {
      const line = original?.[index];
      if (line !== undefined) {
        const previous = splitRow(line);
        if (
          previous.length === row.length &&
          previous.every((v, c) => v === row[c].trim())
        )
          return line;
      }
      const cells = row.map((value) => value.trim().replaceAll("|", "\\|"));
      return "| " + cells.join(" | ") + " |";
    })
    .join("\n");
}

export type Axis = "row" | "col";
type Span = [number, number];
const formulaTokens =
  /"(?:[^"]|"")*"|((?:'(?:[^']|'')+'|[a-z_][a-z0-9_.]*)!)?(\$?[a-z]+\$?[1-9]\d*(?:\s*:\s*\$?[a-z]+\$?[1-9]\d*)?)/gi;

export function mapTableNames(value: string, rename: (name: string) => string) {
  if (!value.startsWith("=")) return value;
  return value.replace(formulaTokens, (token, prefix, range) => {
    if (!prefix) return token;
    const name = sheetName(prefix);
    const next = rename(name);
    return name === next ? token : sheetPrefix(next) + range;
  });
}

export type TableEdit = { axis: Axis } & (
  | { positions: number[] }
  | { from: number; to: number }
  | { index: number; delta: 1 | -1 }
);
type Scope = { name: string; local: boolean };
// Rewrite only addresses, preserving quoted strings and absolute markers.
function rewriteFormula(
  value: string,
  axis: Axis,
  map: (start: number, end: number) => Span[],
  scope?: Scope,
) {
  if (!value.startsWith("=")) return value;
  return value.replace(
    formulaTokens,
    (token, prefix: string | undefined, range: string) => {
      if (token.startsWith('"')) return token;
      if (
        prefix
          ? sheetName(prefix).toUpperCase() !== scope?.name.toUpperCase()
          : scope && !scope.local
      )
        return token;
      const parts = range.split(/\s*:\s*/);
      try {
        const refs = parts.map(reference);
        const first = refs[0][axis],
          last = refs[1]?.[axis] ?? first;
        const spans = map(Math.min(first, last), Math.max(first, last));
        if (!spans.length) return "#REF!";
        const ranges = spans.map(
          ([start, end]) =>
            (prefix ?? "") +
            refs
              .map((ref, i) => {
                const pos = (first > last ? i === 1 : i === 0) ? start : end;
                if (ref[axis] === pos) return parts[i];
                const row = axis === "row" ? pos : ref.row;
                const col = axis === "col" ? pos : ref.col;
                return (
                  (parts[i].startsWith("$") ? "$" : "") +
                  columnName(col) +
                  (/\$\d/.test(parts[i]) ? "$" : "") +
                  row
                );
              })
              .join(":"),
        );
        if (ranges.length === 1) return ranges[0];
        return (
          (axis === "row" ? "VSTACK" : "HSTACK") + "(" + ranges.join(",") + ")"
        );
      } catch {
        return token;
      }
    },
  );
}

export function editReferences(value: string, edit: TableEdit, scope?: Scope) {
  const { axis } = edit;
  if ("delta" in edit) {
    const { index, delta } = edit;
    return rewriteFormula(
      value,
      axis,
      (start, end) => {
        if (delta < 0 && start === index && end === index) return [];
        return [
          [
            start > index || (start === index && delta > 0)
              ? start + delta
              : start,
            end >= index ? end + delta : end,
          ],
        ];
      },
      scope,
    );
  }
  if ("positions" in edit) {
    const { positions } = edit;
    return rewriteFormula(
      value,
      axis,
      (start, end) => {
        if (
          start >= positions.length ||
          (start <= 1 && end >= positions.length - 1)
        )
          return [[start, end]];
        const sorted = positions.slice(start, end + 1).sort((a, b) => a - b);
        const spans: Span[] = [];
        for (const n of sorted) {
          const last = spans.at(-1);
          if (last && last[1] + 1 === n) last[1] = n;
          else spans.push([n, n]);
        }
        if (end >= positions.length) spans.push([positions.length, end]);
        return spans;
      },
      scope,
    );
  }
  const { from, to } = edit;

  function position(n: number) {
    if (n === from) return to;
    if (from < to && n > from && n <= to) return n - 1;
    if (from > to && n >= to && n < from) return n + 1;
    return n;
  }
  // Map whole ranges without enumerating their cells. A move across a
  // boundary can leave the originally referenced cells in separate blocks.
  function remap(start: number, end: number): Span[] {
    if (start === end) return [[position(start), position(start)]];
    const cuts = [from, from + 1, to, to + 1]
      .filter((n) => n > start && n <= end)
      .sort((a, b) => a - b);
    const blocks: Span[] = [];
    let cursor = start;
    for (const cut of [...cuts, end + 1]) {
      if (cursor < cut) blocks.push([position(cursor), position(cut - 1)]);
      cursor = cut;
    }
    const result: Span[] = [];
    for (const block of blocks.sort((a, b) => a[0] - b[0])) {
      const last = result.at(-1);
      if (last && last[1] + 1 === block[0]) last[1] = block[1];
      else result.push(block);
    }
    return result;
  }
  return rewriteFormula(value, axis, remap, scope);
}
export function moveTable(
  table: TableData,
  axis: Axis,
  from: number,
  to: number,
  scope?: Scope,
): TableData {
  const size = axis === "row" ? table.rows.length : table.separators.length;
  if (
    from === to ||
    ![from, to].every(
      (n) => Number.isInteger(n) && n >= (axis === "row" ? 1 : 0) && n < size,
    )
  )
    return table;
  function move<T>(items: T[]) {
    const next = items.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  }
  const rows = axis === "row" ? move(table.rows) : table.rows.map(move);
  return {
    checkboxes: axis === "col" ? move(table.checkboxes) : table.checkboxes,
    separators: axis === "col" ? move(table.separators) : table.separators,
    rows: rows.map((row) =>
      row.map((value) => editReferences(value, { axis, from, to }, scope)),
    ),
  };
}

export function resizeTable(
  table: TableData,
  axis: Axis,
  index: number,
  delta: 1 | -1,
  scope?: Scope,
): TableData {
  const separators = table.separators.slice();
  const checkboxes = table.checkboxes.slice();
  const rows = table.rows.map((row) => row.slice());
  const size = axis === "row" ? rows.length : separators.length;
  if (
    (delta === 1 &&
      (size + 1) * (axis === "row" ? separators.length : rows.length) >
        maxCells) ||
    index < (axis === "row" ? 1 : 0) ||
    index >= size + (delta === 1 ? 1 : 0) ||
    (axis === "col" && size === 1 && delta < 0)
  )
    return table;
  if (axis === "row") {
    if (delta === 1)
      rows.splice(
        index,
        0,
        separators.map(() => ""),
      );
    else rows.splice(index, 1);
  } else {
    if (delta === 1) checkboxes.splice(index, 0, false);
    else checkboxes.splice(index, 1);
    if (delta === 1) separators.splice(index, 0, "---");
    else separators.splice(index, 1);
    for (const row of rows) {
      if (delta === 1) row.splice(index, 0, "");
      else row.splice(index, 1);
    }
  }
  return {
    separators,
    checkboxes,
    rows: rows.map((row) =>
      row.map((v) => editReferences(v, { axis, index, delta }, scope)),
    ),
  };
}

export function pasteCells(
  table: TableData,
  row: number,
  col: number,
  text: string,
) {
  const pasted = text
    .replace(/\r\n?/g, "\n")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.split("\t"));
  const width = pasted.reduce(
    (n, line) => Math.max(n, col + line.length),
    table.separators.length,
  );
  const height = Math.max(row + pasted.length, table.rows.length);
  if (width * height > maxCells) return table;
  const separators = Array.from(
    { length: width },
    (_, c) => table.separators[c] ?? "---",
  );
  const rows = Array.from({ length: height }, (_, r) =>
    separators.map(
      (_, c) => pasted[r - row]?.[c - col] ?? table.rows[r]?.[c] ?? "",
    ),
  );
  return {
    rows,
    separators,
    checkboxes: separators.map((_, c) => table.checkboxes[c] ?? false),
  };
}

export function sortTable(
  table: TableData,
  values: string[][],
  col: number,
  top: number,
  bottom: number,
  direction: 1 | -1,
  name: string,
) {
  const first = Math.max(1, top);
  const collator = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: "base",
  });
  const order = table.rows.map((_, i) => i);
  const sorted = order.slice(first, bottom + 1).sort((a, b) => {
    const x = values[a][col].trim(),
      y = values[b][col].trim();
    if (!x || !y) return Number(!x) - Number(!y);
    const diff = Number(x) - Number(y);
    return direction * (Number.isFinite(diff) ? diff : collator.compare(x, y));
  });
  const positions = order.slice();
  sorted.forEach((old, i) => {
    order[first + i] = old;
    positions[old] = first + i;
  });
  const edit: TableEdit = { axis: "row", positions };
  const rows = order.map((i) =>
    table.rows[i].map((value) =>
      editReferences(value, edit, { name, local: true }),
    ),
  );
  return { next: { ...table, rows }, edit };
}

// Map textarea offsets to Markdown, accounting for padding, escaped pipes and
// unescaped pipes inside wiki links. The divider has no editable row.
export function cellSelection(
  source: string,
  row: number,
  col: number,
  text: string,
  start: number,
  end: number,
) {
  const lines = source.split("\n");
  const index = row ? row + 1 : 0;
  const line = lines[index];
  if (!line || start === end) return;
  const masked = line.replace(wikiPattern, (link) => link.replaceAll("|", " "));
  let offset = /^\s*\|/.exec(masked)?.[0].length ?? 0;
  for (let i = 0; i < col; i++) {
    const separator = masked.slice(offset).search(/(?<!\\)\|/);
    if (separator < 0) return;
    offset += separator + 1;
  }
  offset += line.slice(offset).length - line.slice(offset).trimStart().length;
  const raw = text.trim();
  const leading = text.length - text.trimStart().length;
  const base =
    lines.slice(0, index).reduce((sum, l) => sum + l.length + 1, 0) + offset;
  const initial = offset;
  const offsets = [base];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "|" && line.startsWith("\\|", offset)) offset++;
    if (line[offset++] !== raw[i]) return;
    offsets.push(base + offset - initial);
  }
  const from = offsets[Math.max(0, start - leading)],
    to = offsets[Math.min(raw.length, end - leading)];
  if (from < to) return { from, to };
}
