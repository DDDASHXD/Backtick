import assert from "node:assert/strict"
import { test } from "node:test"

import {
  ChangeSet,
  EditorState,
  Text,
  type Transaction,
} from "@codemirror/state"

import {
  continueAlphabeticalList,
  formatOrderedMarker,
  indentOrderedListLess,
  indentOrderedListMore,
  parseOrderedListLine,
  renumberOrderedListChanges,
} from "../lib/markdown-ordered-lists"

const applyRenumber = (markdown: string) => {
  const doc = Text.of(markdown.split("\n"))
  return ChangeSet.of(renumberOrderedListChanges(doc), doc.length)
    .apply(doc)
    .toString()
}

test("parseOrderedListLine reads decimal and alphabetical markers", () => {
  assert.deepEqual(parseOrderedListLine("  3. subitem"), {
    indent: 2,
    token: "3",
    kind: "decimal",
    value: 3,
    marker: ".",
    gap: " ",
    content: "subitem",
  })
  assert.deepEqual(parseOrderedListLine("a. alpha"), {
    indent: 0,
    token: "a",
    kind: "lower-alpha",
    value: 1,
    marker: ".",
    gap: " ",
    content: "alpha",
  })
  assert.deepEqual(parseOrderedListLine("B) Beta"), {
    indent: 0,
    token: "B",
    kind: "upper-alpha",
    value: 2,
    marker: ")",
    gap: " ",
    content: "Beta",
  })
  assert.equal(parseOrderedListLine("- bullet"), null)
})

test("formatOrderedMarker covers letters through z", () => {
  assert.equal(formatOrderedMarker(1, "lower-alpha"), "a")
  assert.equal(formatOrderedMarker(2, "upper-alpha"), "B")
  assert.equal(formatOrderedMarker(26, "lower-alpha"), "z")
})

test("renumberOrderedListChanges restarts nested lists at 1", () => {
  const input = [
    "1. Item 1",
    "2. Item 2",
    "  3. subitem 1",
    "    4. subsubitem 1",
    "5. Item 3",
  ].join("\n")
  assert.equal(
    applyRenumber(input),
    [
      "1. Item 1",
      "2. Item 2",
      "  1. subitem 1",
      "    1. subsubitem 1",
      "3. Item 3",
    ].join("\n"),
  )
})

test("renumberOrderedListChanges keeps alphabetical sequences", () => {
  assert.equal(
    applyRenumber(["a. one", "c. two", "  d. nested", "e. three"].join("\n")),
    ["a. one", "b. two", "  a. nested", "c. three"].join("\n"),
  )
})

const runCommand = (
  command: typeof indentOrderedListMore,
  state: EditorState,
) => {
  let next = state
  const ran = command({
    state,
    dispatch: (tr) => {
      next = (tr as Transaction).state
    },
  })
  return { ran, next }
}

test("Tab indent on an ordered item nests and restarts at 1", () => {
  const start = ["1. Item 1", "2. Item 2", "3. next"].join("\n")
  const { ran, next } = runCommand(
    indentOrderedListMore,
    EditorState.create({
      doc: start,
      selection: { anchor: start.indexOf("3. next") + 2 },
    }),
  )
  assert.equal(ran, true)
  assert.equal(
    next.doc.toString(),
    ["1. Item 1", "2. Item 2", "  1. next"].join("\n"),
  )
})

test("Tab indent on an alphabetical item restarts at a", () => {
  const start = ["a. one", "b. two"].join("\n")
  const { ran, next } = runCommand(
    indentOrderedListMore,
    EditorState.create({
      doc: start,
      selection: { anchor: start.indexOf("b. two") + 2 },
    }),
  )
  assert.equal(ran, true)
  assert.equal(next.doc.toString(), ["a. one", "  a. two"].join("\n"))
})

test("Shift-Tab outdent rejoins the parent sequence", () => {
  const start = [
    "1. Item 1",
    "2. Item 2",
    "  1. nested",
    "3. Item 3",
  ].join("\n")
  const { ran, next } = runCommand(
    indentOrderedListLess,
    EditorState.create({
      doc: start,
      selection: { anchor: start.indexOf("1. nested") + 2 },
    }),
  )
  assert.equal(ran, true)
  assert.equal(
    next.doc.toString(),
    ["1. Item 1", "2. Item 2", "3. nested", "4. Item 3"].join("\n"),
  )
})

test("Enter continues alphabetical lists", () => {
  const start = "a. alpha"
  const { ran, next } = runCommand(
    continueAlphabeticalList,
    EditorState.create({
      doc: start,
      selection: { anchor: start.length },
    }),
  )
  assert.equal(ran, true)
  assert.equal(next.doc.toString(), "a. alpha\nb. ")
})

test("indent falls through for non-list lines", () => {
  const { ran, next } = runCommand(
    indentOrderedListMore,
    EditorState.create({
      doc: "plain",
      selection: { anchor: 0 },
    }),
  )
  assert.equal(ran, true)
  assert.equal(next.doc.toString(), "  plain")
})
