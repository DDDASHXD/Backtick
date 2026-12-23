import assert from "node:assert/strict"
import { test } from "node:test"

import { EditorState } from "@codemirror/state"

import { sourceEditorExtensions } from "../lib/editor-extensions"
import {
  editorCursorStatus,
  formatEditorCursorLabel,
  formatEditorLengthLabel,
  formatEditorSpacesLabel,
  nextEditorIndent,
} from "../lib/editor-status"
import { editorDefaults } from "../lib/personal-appearance"
import { editorIndentExtensions } from "../lib/editor-extensions"

test("cursor status labels match the HackMD status bar wording", () => {
  const state = EditorState.create({
    doc: "Hello\nworld",
    selection: { anchor: 7 },
    extensions: editorIndentExtensions(editorDefaults),
  })
  const status = editorCursorStatus(state)
  assert.deepEqual(status, {
    line: 2,
    column: 2,
    lines: 2,
    length: 11,
    tabSize: 4,
    indentStyle: "spaces",
  })
  assert.equal(formatEditorCursorLabel(status), "Line 2, Columns 2 — 2 Lines")
  assert.equal(formatEditorSpacesLabel(status), "Spaces: 4")
  assert.equal(formatEditorLengthLabel(status), "Length: 11")
})

test("indent control cycles spaces and tabs sizes", () => {
  assert.deepEqual(nextEditorIndent("spaces", 4), {
    editorIndentStyle: "spaces",
    editorTabSize: 8,
  })
  assert.deepEqual(nextEditorIndent("spaces", 8), {
    editorIndentStyle: "tabs",
    editorTabSize: 2,
  })
  assert.deepEqual(nextEditorIndent("tabs", 4), {
    editorIndentStyle: "tabs",
    editorTabSize: 8,
  })
  assert.deepEqual(nextEditorIndent("tabs", 8), {
    editorIndentStyle: "spaces",
    editorTabSize: 2,
  })
  assert.equal(
    formatEditorSpacesLabel({
      line: 1,
      column: 1,
      lines: 1,
      length: 0,
      tabSize: 4,
      indentStyle: "tabs",
    }),
    "Tabs: 4"
  )
})

test("relative line numbers can show without absolute line numbers enabled", () => {
  const withRelative = sourceEditorExtensions(
    {
      ...editorDefaults,
      editorLineNumbers: false,
      editorRelativeLineNumbers: true,
    },
    "light"
  )
  const withoutNumbers = sourceEditorExtensions(
    {
      ...editorDefaults,
      editorLineNumbers: false,
      editorRelativeLineNumbers: false,
    },
    "light"
  )
  assert.ok(withRelative.flat().length > withoutNumbers.flat().length)
  assert.equal(
    editorCursorStatus(
      EditorState.create({
        doc: "a\nb\nc",
        selection: { anchor: 2 },
        extensions: withRelative,
      })
    ).line,
    2
  )
})
