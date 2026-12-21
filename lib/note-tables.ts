import { syntaxTree } from "@codemirror/language";
import type { EditorState, Text } from "@codemirror/state";
import { calculateWorkbook } from "./table-formulas";
import {
  editReferences,
  mapTableNames,
  parseTable,
  pasteCells,
  serializeTable,
  type TableData,
  type TableEdit,
} from "./smart-table";

export type NoteTable = {
  from: number;
  blockFrom: number;
  source: string;
  data: TableData;
  name: string;
  index: number;
};

export function titleError(name: string) {
  if (!name) return "Enter a table name.";
  if (name.length > 80) return "Use 80 characters or fewer.";
  if (/[<>|\r\n]/.test(name) || name.includes("--"))
    return "Avoid <, >, | and double hyphens.";
  return "";
}

function titleLine(name: string) {
  return "<!-- backtick-table: " + name + " -->\n";
}

function collect(state: EditorState, tree: ReturnType<typeof syntaxTree>) {
  const sheets: NoteTable[] = [];
  const byPosition = new Map<number, NoteTable>();
  const names = new Set<string>();
  tree.iterate({
    enter(node) {
      if (node.name === "Document") return;
      if (node.name !== "Table") return false;
      const source = state.sliceDoc(node.from, node.to);
      const data = parseTable(source);
      if (!data) return false;
      const prev = node.node.prevSibling;
      let name = "",
        blockFrom = node.from;
      if (prev?.name === "CommentBlock" && prev.to === node.from - 1) {
        const title = /^<!-- backtick-table: (.+) -->$/
          .exec(state.sliceDoc(prev.from, prev.to))?.[1]
          .trim();
        if (title && !titleError(title)) {
          blockFrom = prev.from;
          if (!names.has(title.toUpperCase())) {
            name = title;
            names.add(name.toUpperCase());
          }
        }
      }
      const sheet = {
        from: node.from,
        blockFrom,
        source,
        data,
        name,
        index: sheets.length,
      };
      sheets.push(sheet);
      byPosition.set(sheet.from, sheet);
      return false;
    },
  });
  for (const sheet of sheets) {
    if (sheet.name) continue;
    let n = sheet.index + 1;
    while (names.has("TABLE " + n)) n++;
    sheet.name = "Table " + n;
    names.add(sheet.name.toUpperCase());
  }
  const inputs = sheets.map((s) => ({ name: s.name, rows: s.data.rows }));
  const ticking = sheets.some((s) => /=.*\b(?:NOW|TODAY)\s*\(/i.test(s.source));
  let values: string[][][] | undefined;
  let lastSecond = -1;
  return {
    tree,
    sheets,
    byPosition,
    ticking,
    valuesAt(index: number, now: Date) {
      const second = Math.floor(now.getTime() / 1000);
      if (!values || (ticking && lastSecond !== second)) {
        values = calculateWorkbook(inputs, now);
        lastSecond = second;
      }
      return values[index];
    },
  };
}

export type NoteTables = ReturnType<typeof collect>;
const documents = new WeakMap<Text, NoteTables>();
export function noteTables(state: EditorState) {
  const tree = syntaxTree(state);
  let tables = documents.get(state.doc);
  if (!tables || tables.tree !== tree) {
    tables = collect(state, tree);
    documents.set(state.doc, tables);
  }
  return tables;
}

function replacement(sheet: NoteTable, text: string) {
  const { source, from } = sheet;
  if (text === source) return [];
  let start = 0,
    end = 0;
  while (source[start] === text[start]) start++;
  while (
    end < Math.min(source.length, text.length) - start &&
    source.at(-1 - end) === text.at(-1 - end)
  )
    end++;
  return [
    {
      from: from + start,
      to: from + source.length - end,
      insert: text.slice(start, text.length - end),
    },
  ];
}

// Keep a rename or structural edit and all dependent references in one undo step.
export function tableChanges(
  book: NoteTables,
  sheet: NoteTable,
  next: TableData,
  edit?: TableEdit,
  rename?: string,
) {
  const referenced = new Set<string>();
  const changes = book.sheets.flatMap((other) => {
    const local = other === sheet;
    if (!local && !edit && !rename) return [];
    const data = local ? next : other.data;
    const rows = data.rows.map((row) =>
      row.map((raw) => {
        const value =
          edit && !local
            ? editReferences(raw, edit, { name: sheet.name, local: false })
            : raw;
        return mapTableNames(value, (name) => {
          const target =
            rename && name.toUpperCase() === sheet.name.toUpperCase()
              ? rename
              : name;
          referenced.add(target.toUpperCase());
          return target;
        });
      }),
    );
    if (
      !local &&
      !rows.some((row, r) => row.some((cell, c) => cell !== data.rows[r][c]))
    )
      return [];
    return replacement(other, serializeTable({ ...data, rows }, other.source));
  });
  // Pin referenced automatic names so inserting an earlier table won't retarget a formula.
  for (const other of book.sheets) {
    const title = other === sheet && rename ? rename : other.name;
    if (
      (other === sheet && rename) ||
      (other.blockFrom === other.from && referenced.has(title.toUpperCase()))
    ) {
      changes.push({
        from: other.blockFrom,
        to: other.from,
        insert: titleLine(title),
      });
    }
  }
  return changes.sort((a, b) => a.from - b.from || a.to - b.to);
}

export type CellRange = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};
export type TableCut = { sheet: NoteTable; range: CellRange; text: string };

export function clearCells(
  table: TableData,
  { top, bottom, left, right }: CellRange,
) {
  return {
    ...table,
    rows: table.rows.map((line, y) =>
      y < top || y > bottom
        ? line
        : line.map((value, x) => (x >= left && x <= right ? "" : value)),
    ),
  };
}

export function rangeText(
  table: TableData,
  { top, bottom, left, right }: CellRange,
) {
  const text = table.rows
    .slice(top, bottom + 1)
    .map((line) => line.slice(left, right + 1).join("\t"))
    .join("\n");
  // pasteCells strips one terminal newline from spreadsheet data.
  return text.endsWith("\n") ? text + "\n" : text;
}

export function tablePaste(
  book: NoteTables,
  sheet: NoteTable,
  target: CellRange,
  clipboard: string,
  cut?: TableCut,
) {
  const { top, bottom, left, right } = target;
  let text = clipboard.replace(/\r\n?/g, "\n");
  if (!text) return;
  const source = cut && book.byPosition.get(cut.sheet.from);
  const move =
    cut && source && source.source === cut.sheet.source && text === cut.text;
  if (!move && !/[\t\n]/.test(text)) {
    text = Array(bottom - top + 1)
      .fill(
        Array(right - left + 1)
          .fill(text)
          .join("\t"),
      )
      .join("\n");
  }
  // Clear a copy first so overlapping destinations always win. Never commit
  // either half of the move if the destination exceeds the table limit.
  const cleared = move ? clearCells(source.data, cut.range) : undefined;
  const base = cleared && source === sheet ? cleared : sheet.data;
  const next = pasteCells(base, top, left, text);
  if (next === base) return;
  const changes = tableChanges(book, sheet, next);
  if (cleared && source && source !== sheet) {
    changes.push(
      ...replacement(source, serializeTable(cleared, source.source)),
    );
    changes.sort((a, b) => a.from - b.from || a.to - b.to);
  }
  return { next, changes };
}
