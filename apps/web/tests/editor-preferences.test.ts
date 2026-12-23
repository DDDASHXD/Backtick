import assert from "node:assert/strict"
import { test } from "node:test"

import { history, undoDepth } from "@codemirror/commands"
import { Compartment, EditorState } from "@codemirror/state"
import { EditorView } from "@codemirror/view"

import { editorFontMetrics, editorSourceStyle } from "../lib/editor-appearance"
import { sourceEditorExtensions } from "../lib/editor-extensions"
import { editorDefaults } from "../lib/personal-appearance"

test("reconfiguring editor preferences preserves unsaved text, selection, and undo history", () => {
  const compartment = new Compartment()
  const initial = EditorState.create({
    doc: "# Note",
    extensions: [
      history(),
      compartment.of(sourceEditorExtensions(editorDefaults, "dark")),
    ],
  })
  assert.equal(initial.facet(EditorView.darkTheme), true)
  assert.ok(
    initial
      .facet(EditorView.contentAttributes)
      .some(
        (attrs) =>
          typeof attrs !== "function" && attrs.class === "cm-lineWrapping"
      )
  )
  const edited = initial.update({
    changes: { from: 6, insert: " edited" },
    selection: { anchor: 13 },
  }).state
  const changed = edited.update({
    effects: compartment.reconfigure(
      sourceEditorExtensions(
        {
          editorTheme: "sepia",
          editorLineNumbers: false,
          editorLineWrap: false,
          editorHighlightActiveLine: false,
          editorSpellcheck: true,
          editorSmartPaste: false,
          editorRelativeLineNumbers: true,
          editorIndentStyle: "tabs",
          editorTabSize: 2,
        },
        "dark"
      )
    ),
  }).state

  assert.equal(changed.facet(EditorView.darkTheme), false)
  const attrs = changed.facet(EditorView.contentAttributes)
  assert.ok(
    !attrs.some(
      (value) =>
        typeof value !== "function" && value.class === "cm-lineWrapping"
    )
  )
  assert.ok(
    attrs.some(
      (value) => typeof value !== "function" && value.spellcheck === "true"
    )
  )
  assert.equal(changed.doc.toString(), "# Note edited")
  assert.equal(changed.selection.main.head, 13)
  assert.equal(undoDepth(changed), 1)
  assert.equal(
    EditorState.create({
      extensions: sourceEditorExtensions(
        { ...editorDefaults, editorTheme: "dark" },
        "light"
      ),
    }).facet(EditorView.darkTheme),
    true
  )
})

test("fixed sizes remain independent of app scaling and distinct on touch screens", () => {
  const sizes = Object.entries(editorFontMetrics)
  assert.equal(new Set(sizes.map(([, { desktop }]) => desktop)).size, 4)
  assert.equal(new Set(sizes.map(([, { touch }]) => touch)).size, 4)
  for (const [, { touch }] of sizes) assert.ok(touch >= 16)
  assert.deepEqual(editorSourceStyle("app", "small", "extra-large"), {
    "--editor-fixed-font-size": "12px",
    "--editor-fixed-touch-font-size": "16px",
  })
  assert.deepEqual(editorSourceStyle("app", "app"), {})
  assert.deepEqual(editorSourceStyle("app", "app", "extra-large"), {
    "--editor-app-scale": 1.25,
  })
})
