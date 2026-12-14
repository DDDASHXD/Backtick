import assert from "node:assert/strict"
import { test } from "node:test"
import { markdown } from "@codemirror/lang-markdown"
import { EditorState } from "@codemirror/state"
import { yamlFrontmatter } from "@codemirror/lang-yaml"
import { runScopeHandlers, type EditorView } from "@codemirror/view"
import { richMarkdown } from "../lib/rich-markdown"
import { continueTodo, todoEnterKeymap } from "../lib/todo-enter"

function enter(doc: string, anchor = doc.length) {
  let state = EditorState.create({
    doc,
    selection: { anchor },
    extensions: markdown(),
  })
  const handled = continueTodo({
    state,
    dispatch: (tr) => {
      state = tr.state
    },
  })
  return handled ? state : null
}

test("Enter continues cards with a fresh marker and exits an empty card", () => {
  for (const doc of [
    "- [{} ] One",
    '- [{"people":["ada@example.org"],"description":"Details","remind":"2026-12-14T11:00Z"}x] Done',
  ]) {
    const next = enter(doc)
    assert.equal(next?.doc.toString(), doc + "\n- [{} ] ")
    assert.equal(next?.selection.main.head, next?.doc.length)
    assert.equal(enter(next!.doc.toString())?.doc.toString(), doc + "\n")
  }
})

test("ordinary lists, code samples and mid-line edits keep normal Enter behavior", () => {
  for (const doc of [
    "- [ ] Task",
    "- Bullet",
    "1. Item",
    "```\n- [{} ] Example",
  ])
    assert.equal(enter(doc), null)
  assert.equal(enter("- [{} ] One", 9), null)
})

test("card continuation takes priority in source and rich Markdown only when enabled", () => {
  const doc = "- [{}x] Done"
  for (const language of [
    yamlFrontmatter({ content: markdown() }),
    richMarkdown({}),
  ]) {
    for (const enabled of [true, false]) {
      const state = EditorState.create({
        doc,
        selection: { anchor: doc.length },
        extensions: [todoEnterKeymap(() => enabled), language],
      })
      let result = ""
      const view = {
        state,
        dispatch: (tr: import("@codemirror/state").Transaction) => {
          result = tr.state.doc.toString()
        },
      } as unknown as EditorView
      runScopeHandlers(
        view,
        { key: "Enter", keyCode: 13 } as KeyboardEvent,
        "editor"
      )
      assert.equal(result, doc + (enabled ? "\n- [{} ] " : "\n- "))
    }
  }
})
