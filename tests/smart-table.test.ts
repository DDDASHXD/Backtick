import assert from "node:assert/strict";
import { test } from "node:test";
import { EditorState } from "@codemirror/state";
import { EditorView, WidgetType } from "@codemirror/view";
import { markdown } from "@codemirror/lang-markdown";
import { GFM } from "@lezer/markdown";
import { calculateTable, columnName } from "../lib/table-formulas";
import {
  setChecked,
  toggleCheckboxColumn,
  moveTable,
  parseTable,
  serializeTable,
  resizeTable,
  pasteCells,
  sortTable,
  editReferences,
  cellSelection,
} from "../lib/smart-table";
import {
  editorDefaults,
  parseAppearancePatch,
} from "../lib/personal-appearance";
import renderBlock from "../lib/vendor/codemirror-rich-markdoc/render-block";

const evaluate = (...formulas: string[]) =>
  calculateTable(
    [
      ["Qty", "Name", "Area"],
      ["2", "Tea", "East"],
      ["6", "Tea", "West"],
      ["10", "Coffee", "West"],
      ["", "Tea", "West"],
      ["text", "", ""],
      formulas.map((s) => "=" + s),
    ],
    new Date(2026, 11, 20, 21, 54, 42),
  ).at(-1)!;

test("numeric aggregates, non-empty counts, arithmetic and multi-letter references", () => {
  assert.deepEqual(
    evaluate(
      ...["sum", "AVERAGE", "MIN", "MAX", "COUNT", "COUNTA"].map(
        (fn) => fn + "(A1:A5)",
      ),
      "($A$2-A1)*3+2^3/2",
      "50%*A3",
    ),
    ["18", "6", "2", "10", "3", "4", "16", "5"],
  );
  assert.equal(columnName(26), "AA");
  assert.equal(
    calculateTable([[], ["=AA1", ...Array(25).fill(""), "99"]])[1][0],
    "99",
  );
});
test("lazy branches, error handling, malformed input and cycles", () => {
  assert.deepEqual(
    evaluate(
      'IF(AND(A1<3,OR(A2=6,A3<>10)), "ok",1/0)',
      'IFERROR(1/0,"fallback")',
      "IF(FALSE,1/0,0)",
      "D6",
      "IFERROR(D6,42)",
      "SUM(",
      "1/0",
    ),
    ["ok", "fallback", "0", "#CYCLE!", "42", "#VALUE!", "#DIV/0!"],
  );
});
test("conditional totals, counts and averages with criteria pairs and wildcards", () => {
  assert.deepEqual(
    evaluate(
      'SUMIF(B1:B4,"tea",A1:A4)',
      'SUMIFS(A1:A4,B1:B4,"T*",C1:C4,"West")',
      'COUNTIF(A1:A4,">"&A1)',
      'COUNTIFS(B1:B4,"Tea",C1:C4,"West")',
      'AVERAGEIF(B1:B4,"Tea",A1:A4)',
      'AVERAGEIFS(A1:A4,C1:C4,"West",A1:A4,">0")',
      'SUMIF(A1:A4,">=6")',
      'AVERAGEIF(A1:A4,"<10")',
    ),
    ["8", "6", "2", "2", "4", "8", "16", "4"],
  );
});
test("text, local dates and split results with blocked spill protection", () => {
  assert.deepEqual(
    evaluate('TRIM("  Hot    tea  ")', 'B1&" "&C1', "TODAY()", "NOW()"),
    ["Hot tea", "Tea East", "2026-12-20", "2026-12-20 21:54:42"],
  );
  assert.deepEqual(
    calculateTable([
      [],
      ['=TEXTSPLIT("x,y",",")', "", '=B1&"!"'],
      ['=TEXTSPLIT("x,y",",")', "occupied"],
    ]).slice(1),
    [
      ["x", "y", "y!"],
      ["#SPILL!", "occupied"],
    ],
  );
});
test("round-trip Markdown alignment, pipes, wiki links, headers, paste and structural references", () => {
  const table = parseTable(
    'Name | Cost\n:--- | ---:\nA\\|B | 1\n[[Title|id]] | 2\nTotal | =SUM($B$1:B2)&"B1"',
  )!;
  assert.deepEqual(table.rows[1], ["A|B", "1"]);
  assert.deepEqual(table.rows[2], ["[[Title|id]]", "2"]);
  assert.deepEqual(parseTable(serializeTable(table)), table);
  const added = resizeTable(resizeTable(table, "row", 2, 1), "col", 1, 1);
  assert.equal(added.rows[4][2], '=SUM($C$1:C3)&"B1"');
  assert.deepEqual(
    resizeTable(resizeTable(added, "row", 2, -1), "col", 1, -1),
    table,
  );
  assert.equal(
    resizeTable(table, "row", 1, -1).rows[2][1],
    '=SUM($B$1:B1)&"B1"',
  );
  assert.deepEqual(pasteCells(table, 3, 1, "a\tb\r\nc\td\r\n").rows.slice(3), [
    ["Total", "a", "b"],
    ["", "c", "d"],
  ]);
});
test("smart tables default on, survive a selection inside the table and respect read-only state", () => {
  assert.equal(editorDefaults.editorSmartTables, true);
  assert.deepEqual(parseAppearancePatch({ editorSmartTables: false }), {
    editorSmartTables: false,
  });
  const marker = new (class extends WidgetType {
    toDOM(): HTMLElement {
      throw Error();
    }
  })();
  for (const readOnly of [false, true]) {
    const state = EditorState.create({
      doc: "a | b\n---|---\n1 | 2",
      selection: { anchor: 2 },
      extensions: [
        EditorState.readOnly.of(readOnly),
        markdown({ extensions: GFM }),
        renderBlock({ render() {}, tableWidget: () => marker }),
      ],
    });
    assert.equal(
      state
        .facet(EditorView.decorations)
        .some(
          (set) =>
            typeof set !== "function" &&
            set.iter().value?.spec.widget === marker,
        ),
      !readOnly,
    );
  }
});

test("a single edit preserves other Markdown lines and formulas can reference a later spill", () => {
  const source = "A | B\n:---- | ---:\n1 |  3\n2 | 4";
  const next = pasteCells(parseTable(source)!, 2, 1, "5");
  assert.equal(
    serializeTable(next, source),
    "A | B\n:---- | ---:\n1 |  3\n| 2 | 5 |",
  );
  const result = calculateTable([[], ["=B2"], ['=TEXTSPLIT("a,b",",")', ""]]);
  assert.equal(result[1][0], "b");
});

test("moving rows and columns updates single addresses, headings and alignment", () => {
  const table = parseTable(
    'Item | Price | Double\n:--- | ---: | :---:\nTea | 3 | =$B$1*2\nCoffee | 4 | =B2*2\nTotal | =SUM(B1:B2) | =C1&"C1"',
  )!;
  const down = moveTable(table, "row", 1, 2);
  assert.deepEqual(down.rows[1], ["Coffee", "4", "=B1*2"]);
  assert.deepEqual(down.rows[2], ["Tea", "3", "=$B$2*2"]);
  assert.deepEqual(down.rows[3], ["Total", "=SUM(B1:B2)", '=C2&"C1"']);
  const right = moveTable(down, "col", 1, 2);
  assert.deepEqual(right.separators, [":---", ":---:", "---:"]);
  assert.deepEqual(right.rows[0], ["Item", "Double", "Price"]);
  assert.deepEqual(right.rows[2], ["Tea", "=$C$2*2", "3"]);
  assert.deepEqual(calculateTable(right.rows)[3], ["Total", "6C1", "7"]);
  assert.deepEqual(
    moveTable(moveTable(right, "col", 2, 1), "row", 2, 1),
    table,
  );
  assert.equal(moveTable(table, "row", 1, 0), table);
  assert.equal(moveTable(table, "col", 0, 3), table);
});
test("moved ranges retain the same cells even when a move separates them", () => {
  const table = parseTable(
    'First | Second | Third | Total\n--- | --- | --- | ---\n2 | 10 | 50 | =SUM(A1:B1)\n4 | 20 | 60 | =SUM(A1:B2)\n8 | 30 | 70 | =SUMIF(A1:A2,">0",B1:B2)',
  )!;
  const across = moveTable(table, "col", 0, 2);
  assert.equal(calculateTable(across.rows)[1][3], "12");
  const down = moveTable(across, "row", 1, 3);
  assert.deepEqual(
    calculateTable(down.rows)
      .slice(1)
      .map((row) => row[3]),
    ["36", "30", "12"],
  );
});

test("checkbox columns keep plain x and blank Markdown cells and recalculate COUNTIF", () => {
  const initial = parseTable(
    '| Name | Notes | Selected | Total |\n| --- | --- | --- | --- |\n| One | a |  | =COUNTIF(C1:C99,"x") |\n| Two | b |  |  |',
  )!;
  assert.equal(toggleCheckboxColumn(initial, 0), initial);
  const boxes = toggleCheckboxColumn(initial, 2);
  const reload = parseTable(serializeTable(boxes))!;
  assert.deepEqual(reload, boxes);
  assert.equal(reload.rows[0][2], "Selected");
  const count = (table: typeof boxes) => calculateTable(table.rows)[1][3];
  assert.equal(count(reload), "0");
  const one = setChecked(reload, 1, 2, true);
  assert.equal(count(one), "1");
  assert.equal(
    serializeTable(one).split("\n")[2],
    '| One | a | x | =COUNTIF(C1:C99,"x") |',
  );
  const two = setChecked(one, 2, 2, true);
  assert.equal(count(two), "2");
  assert.deepEqual(setChecked(one, 1, 2, false), boxes);
  const plain = toggleCheckboxColumn(two, 2);
  assert.equal(plain.rows[1][2], "x");
  assert.ok(!serializeTable(plain).includes("backtick-checkbox"));
  assert.deepEqual(toggleCheckboxColumn(plain, 2), two);
});
test("checkbox type follows column moves, insertion, deletion and pastes", () => {
  const initial = parseTable("| Task | Done |\n| --- | :---: |\n| One | x |")!;
  const boxes = toggleCheckboxColumn(initial, 1);
  const moved = moveTable(boxes, "col", 1, 0);
  assert.deepEqual(moved.checkboxes, [true, false]);
  const shifted = resizeTable(moved, "col", 0, 1);
  assert.deepEqual(shifted.checkboxes, [false, true, false]);
  const added = resizeTable(shifted, "row", 2, 1);
  assert.equal(added.rows[2][1], "");
  assert.equal(setChecked(added, 2, 1, true).rows[2][1], "x");
  const pasted = pasteCells(added, 2, 1, "x\tTwo\tmore");
  assert.deepEqual(pasted.checkboxes, [false, true, false, false]);
  assert.deepEqual(parseTable(serializeTable(pasted)), pasted);
  assert.deepEqual(resizeTable(pasted, "col", 1, -1).checkboxes, [
    false,
    false,
    false,
  ]);
});

test("sorting a range keeps whole rows, headers and formula targets together", () => {
  const table = parseTable(
    "| Qty | Value |\n| --- | --- |\n| 10 | =A1 |\n| 2 | =A2 |\n| 2 | third |\n| 1 | =SUM(A1:A3) |",
  )!;
  const { next, edit } = sortTable(table, table.rows, 0, 0, 3, 1, "Orders");
  assert.deepEqual(next.rows, [
    ["Qty", "Value"],
    ["2", "=A1"],
    ["2", "third"],
    ["10", "=A3"],
    ["1", "=SUM(A1:A3)"],
  ]);
  assert.equal(
    editReferences("=Orders!A1", edit, { name: "Orders", local: false }),
    "=Orders!A3",
  );
  assert.equal(
    sortTable(next, next.rows, 0, 1, 4, -1, "Orders").next.rows[1][0],
    "10",
  );
});

test("cell comment selections map to original Markdown even with escaped pipes and wiki links", () => {
  const source = "| Name | Description |\n|---|---|\n| [[a|b]] | x\\|y z |";
  const range = cellSelection(source, 1, 1, "x|y z", 2, 5)!;
  assert.equal(source.slice(range.from, range.to), "y z");
  assert.deepEqual(cellSelection(source, 0, 0, "Name", 0, 4), {
    from: 2,
    to: 6,
  });
  assert.equal(cellSelection(source, 1, 1, "x|y z", 2, 2), undefined);
});
