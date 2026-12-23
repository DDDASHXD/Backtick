import assert from "node:assert/strict"
import { test } from "node:test"

import { EditorState } from "@codemirror/state"

import {
  editorKeymapLabels,
  editorKeymapOptions,
  sourceEditorKeymap,
} from "../lib/editor-keymaps"
import { editorKeymaps } from "../lib/personal-appearance"

test("keymap options cover Sublime, Emacs, Vim, and Kakoune", () => {
  assert.deepEqual(
    editorKeymapOptions.map((option) => option.value),
    [...editorKeymaps]
  )
  assert.equal(editorKeymapLabels.sublime, "Sublime")
  assert.equal(editorKeymapLabels.kakoune, "Kakoune")
})

test("source keymap extensions load for each modal keymap", () => {
  for (const keymap of editorKeymaps) {
    const extension = sourceEditorKeymap(keymap)
    assert.doesNotThrow(() =>
      EditorState.create({
        doc: "# Note",
        extensions: extension,
      })
    )
  }
})
