import assert from "node:assert/strict";
import { test } from "node:test";
import { EditorState } from "@codemirror/state";
import { markdown } from "@codemirror/lang-markdown";
import { GFM } from "@lezer/markdown";
import {
  noteTables,
  tableChanges,
  titleError,
  rangeText,
  tablePaste,
} from "../lib/note-tables";
import { moveTable, resizeTable, pasteCells } from "../lib/smart-table";
import { createTableCut } from "../components/table-cut";
import { calculateWorkbook } from "../lib/table-formulas";

const stateFor = (doc: string) =>
  EditorState.create({ doc, extensions: markdown({ extensions: GFM }) });
const prices = "| Price |\n| --- |\n| 1 |\n| 2 |";
const totals = "| Total |\n| --- |\n|  |";
test("names are scoped to one note and ignore fenced Markdown", () => {
  const doc = stateFor(
    ["```", prices, "```", "", prices, "", totals].join("\n"),
  );
  assert.deepEqual(
    noteTables(doc).sheets.map((s) => s.name),
    ["Table 1", "Table 2"],
  );
  assert.equal(noteTables(stateFor(totals)).sheets[0].name, "Table 1");
  assert.ok(titleError("a --> b"));
  assert.ok(titleError(""));
});
test("a referenced automatic name survives earlier insertions, renaming and reloading", () => {
  let state = stateFor(prices + "\n\n" + totals);
  let book = noteTables(state);
  const dest = book.sheets[1];
  const next = pasteCells(dest.data, 1, 0, "=SUM('Table 1'!A1:A2)");
  state = state.update({ changes: tableChanges(book, dest, next) }).state;
  assert.equal(noteTables(state).valuesAt(1, new Date())[1][0], "3");
  state = state.update({ changes: { from: 0, insert: totals + "\n\n" } }).state;
  book = noteTables(state);
  const source = book.sheets[1];
  assert.equal(source.name, "Table 1");
  assert.equal(book.valuesAt(2, new Date())[1][0], "3");
  state = state.update({
    changes: tableChanges(book, source, source.data, undefined, "Bob's costs"),
  }).state;
  book = noteTables(stateFor(state.doc.toString()));
  assert.equal(book.sheets[1].name, "Bob's costs");
  assert.equal(book.sheets[2].data.rows[1][0], "=SUM('Bob''s costs'!A1:A2)");
  assert.equal(book.valuesAt(2, new Date())[1][0], "3");
});
test("cross-table references respect absolute addresses, nested formulas, missing tables and cycles", () => {
  const values = calculateWorkbook([
    { name: "Sales", rows: [[], ["=2*4", "=Summary!B1"]] },
    {
      name: "Summary",
      rows: [
        [],
        ["=sales!$A$1+1", "=Sales!B1", '=IFERROR(Unknown!A1,"missing")'],
      ],
    },
    { name: "Report", rows: [[], ["=Summary!A1+Sales!A1", "=NoSuchTable!A1"]] },
  ]);
  assert.deepEqual(values[1][1], ["9", "#CYCLE!", "missing"]);
  assert.deepEqual(values[2][1], ["17", "#REF!"]);
});
test("structural edits only rewrite references pointing at the edited table", () => {
  let state = stateFor(
    "<!-- backtick-table: Costs -->\n" +
      prices +
      "\n\n" +
      totals.replace("|  |", '| =Costs!A1&"Costs!A1" |'),
  );
  let book = noteTables(state);
  let source = book.sheets[0];
  const moved = moveTable(source.data, "row", 1, 2, {
    name: "Costs",
    local: true,
  });
  state = state.update({
    changes: tableChanges(book, source, moved, { axis: "row", from: 1, to: 2 }),
  }).state;
  book = noteTables(state);
  assert.equal(book.sheets[1].data.rows[1][0], '=Costs!A2&"Costs!A1"');
  source = book.sheets[0];
  const added = resizeTable(source.data, "col", 0, 1, {
    name: "Costs",
    local: true,
  });
  state = state.update({
    changes: tableChanges(book, source, added, {
      axis: "col",
      index: 0,
      delta: 1,
    }),
  }).state;
  book = noteTables(state);
  assert.equal(book.sheets[1].data.rows[1][0], '=Costs!B2&"Costs!A1"');
  assert.equal(book.valuesAt(1, new Date())[1][0], "1Costs!A1");
});

const firstCell = { top: 1, bottom: 1, left: 0, right: 0 };

test("a cut is deferred, and overlapping paste writes from the original cells", () => {
  const state = stateFor(prices);
  const book = noteTables(state);
  const sheet = book.sheets[0];
  const range = { ...firstCell, bottom: 2 };
  const text = rangeText(sheet.data, range);
  const cut = { sheet, range, text };
  assert.equal(text, "1\n2");
  const result = tablePaste(
    book,
    sheet,
    { ...firstCell, top: 2, bottom: 2 },
    "1\r\n2",
    cut,
  )!;
  assert.deepEqual(sheet.data.rows, [["Price"], ["1"], ["2"]]);
  assert.deepEqual(result.next.rows, [["Price"], [""], ["1"], ["2"]]);
  assert.deepEqual(tablePaste(book, sheet, range, text, cut)?.changes, []);
  assert.equal(
    tablePaste(
      book,
      sheet,
      { ...firstCell, top: 19999, bottom: 19999 },
      text,
      cut,
    ),
    undefined,
  );
});

test("a cut across tables is a single reversible change, even when the source precedes the target", () => {
  const state = stateFor(prices + "\n\n" + totals);
  const book = noteTables(state);
  const [sheet, destination] = book.sheets;
  const cut = {
    sheet,
    range: firstCell,
    text: rangeText(sheet.data, firstCell),
  };
  const result = tablePaste(book, destination, firstCell, cut.text, cut)!;
  const tr = state.update({ changes: result.changes });
  const after = noteTables(tr.state).sheets;
  assert.equal(after[0].data.rows[1][0], "");
  assert.equal(after[1].data.rows[1][0], "1");
  assert.equal(
    tr.changes.invert(state.doc).apply(tr.newDoc).toString(),
    state.doc.toString(),
  );
});

test("normal paste fills the selection and unrelated clipboard data leaves the source intact", () => {
  const state = stateFor(prices + "\n\n" + totals);
  const book = noteTables(state);
  const [sheet, destination] = book.sheets;
  const cut = { sheet, range: firstCell, text: "1" };
  const result = tablePaste(
    book,
    destination,
    { ...firstCell, bottom: 2 },
    "other",
    cut,
  )!;
  const after = noteTables(
    state.update({ changes: result.changes }).state,
  ).sheets;
  assert.equal(after[0].source, prices);
  assert.deepEqual(after[1].data.rows, [["Total"], ["other"], ["other"]]);
  const changed = noteTables(
    stateFor(prices.replace("1", "9") + "\n\n" + totals),
  );
  const stale = tablePaste(changed, changed.sheets[1], firstCell, "1", cut)!;
  assert.ok(
    stale.changes.every((change) => change.from >= changed.sheets[1].from),
  );
});

test("pending cuts survive selection changes and cancel on Escape, copy, or edits", () => {
  const doc = new EventTarget();
  const controller = createTableCut(doc as Document);
  const sheet = noteTables(stateFor(prices)).sheets[0];
  const cut = { sheet, range: firstCell, text: "1" };
  try {
    controller.set(cut);
    controller.update({ docChanged: false });
    assert.equal(controller.get(), cut);
    doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    assert.equal(controller.get(), undefined);
    controller.set(cut);
    doc.dispatchEvent(new Event("copy"));
    assert.equal(controller.get(), undefined);
    controller.set(cut);
    controller.update({ docChanged: true });
    assert.equal(controller.get(), undefined);
  } finally {
    controller.destroy();
  }
});
