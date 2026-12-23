import assert from "node:assert/strict"
import { test } from "node:test"

import { history, undo } from "@codemirror/commands"
import { EditorState } from "@codemirror/state"

import {
  beginImageDrop,
  finishImageDrop,
  imageDropPositions,
  isImageDropFile,
} from "../lib/editor-image-drop"

test("drop positions follow edits and a multi-image drop is one undo step", () => {
  let state = EditorState.create({
    doc: "first\nsecond",
    selection: { anchor: 0 },
    extensions: [imageDropPositions, history()],
  })
  const drop = Symbol()
  state = state.update(beginImageDrop(drop, 6)).state
  state = state.update({
    changes: { from: 0, insert: "typed " },
    selection: { anchor: 2 },
  }).state
  assert.equal(state.field(imageDropPositions).get(drop), 12)

  const first = "https://backtick.test/api/uploads/aaaaaaaaaaaaaaaaaaaaaaaa"
  const second = "https://backtick.test/api/uploads/bbbbbbbbbbbbbbbbbbbbbbbb"
  state = state.update(finishImageDrop(state, drop, [first, second])).state
  assert.equal(
    state.doc.toString(),
    `typed first\n![image](${first})\n![image](${second})second`,
  )
  assert.equal(state.selection.main.anchor, 2)
  assert.equal(state.field(imageDropPositions).size, 0)
  assert.ok(
    undo({
      state,
      dispatch: (transaction) => {
        state = transaction.state
      },
    }),
  )
  assert.equal(state.doc.toString(), "typed first\nsecond")
})

test("a failed drop clears its position without changing the note", () => {
  let state = EditorState.create({
    doc: "text",
    extensions: [imageDropPositions],
  })
  const drop = Symbol()
  state = state.update(beginImageDrop(drop, 4)).state
  const failed = state.update(finishImageDrop(state, drop, []))
  assert.equal(failed.docChanged, false)
  assert.equal(failed.state.field(imageDropPositions).size, 0)
  assert.equal(isImageDropFile({ type: "", name: "photo.jpeg" }), true)
  assert.equal(isImageDropFile({ type: "image/png", name: "" }), true)
  assert.equal(isImageDropFile({ type: "text/plain", name: "note.md" }), false)
})
