import { EditorState, type TransactionSpec } from "@codemirror/state"
import { EditorView } from "@codemirror/view"
import {
  commentExtensions,
  connectComments,
} from "../components/comment-editor"
import assert from "node:assert/strict"
import { test } from "node:test"
import { anchorAt, locate, validAnchor } from "../lib/annotations"

test("distinguishes repeated selections when lines move", () => {
  const text = "first item\nsecond item\nthird item"
  const from = text.indexOf("item", 11)
  const a = anchorAt(text, from, from + 4)
  assert.equal(locate("more item\n" + text, a), from + 10)
  assert.equal(locate("first item\nsecond item\nchanged", a), from)
})
test("uses UTF-16 offsets and handles missing passages", () => {
  const text = "😊 abc\ndef"
  const a = anchorAt(text, 3, 8)
  assert.equal(a.quote, "abc\nd")
  assert.equal(locate("xyz", a), -1)
  assert.equal(locate("prefix " + text, a), 10)
})
test("accepts plugin anchors and rejects malformed selections", () => {
  assert.ok(validAnchor({ key: "sheet/A2", quote: "123" }))
  assert.equal(locate("123", { key: "sheet/A2", quote: "123" }), -1)
  for (const a of [
    { quote: " " },
    { quote: "a", from: -1 },
    { quote: "x".repeat(10001) },
    { quote: "a", key: "x".repeat(513) },
  ])
    assert.equal(validAnchor(a), false)
})

test("thread navigation follows the mapped selection after editing the passage", () => {
  const anchor = anchorAt("abc hello", 4, 9)
  type Api = Parameters<typeof connectComments>[0]
  let navigate: Parameters<Api["onNavigate"]>[0] = () => assert.fail()
  const api: Api = {
    open() {},
    close() {},
    offer() {},
    dismissOffer() {},
    compose() {},
    subscribe(listener) {
      listener([{ id: "thread", anchor, messages: [], resolved: false }], null)
      return () => {}
    },
    onNavigate(listener) {
      navigate = listener
      return () => {}
    },
  }
  let state = EditorState.create({
    doc: "abc hello",
    extensions: commentExtensions(api),
  })
  let target = -1
  const view = {
    get state() {
      return state
    },
    dispatch(spec: TransactionSpec) {
      const tr = state.update(spec)
      state = tr.state
      const value = tr.effects[0]?.value as
        { range?: { head: number } } | undefined
      if (value?.range) target = value.range.head
    },
  }
  const disconnect = connectComments(api, [view as unknown as EditorView])
  view.dispatch({
    changes: [
      { from: 0, insert: "new " },
      { from: 6, insert: "!" },
    ],
  })
  navigate(anchor)
  assert.equal(target, 8)
  disconnect()
})
