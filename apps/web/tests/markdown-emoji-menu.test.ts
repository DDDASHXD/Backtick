import assert from "node:assert/strict"
import { test } from "node:test"

import { CompletionContext } from "@codemirror/autocomplete"
import { markdown } from "@codemirror/lang-markdown"
import { ensureSyntaxTree } from "@codemirror/language"
import { EditorState } from "@codemirror/state"

import {
  emojiMenuCompletions,
  isEmojiMenuTrigger,
  markdownEmojiCompletion,
} from "../lib/markdown-emoji-menu"

const stateAt = (doc: string) => {
  const pos = doc.indexOf("|")
  assert.ok(pos >= 0, "cursor marker | required")
  const clean = doc.slice(0, pos) + doc.slice(pos + 1)
  const state = EditorState.create({
    doc: clean,
    selection: { anchor: pos },
    extensions: [markdown()],
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  return { state, pos }
}

const query = (doc: string) => {
  const { state, pos } = stateAt(doc)
  return markdownEmojiCompletion(new CompletionContext(state, pos, false))
}

test("emoji menu opens after whitespace and at line start", () => {
  assert.equal(isEmojiMenuTrigger(""), true)
  assert.equal(isEmojiMenuTrigger(" "), true)
  assert.equal(isEmojiMenuTrigger("("), true)
  assert.equal(isEmojiMenuTrigger("a"), false)
  assert.equal(isEmojiMenuTrigger("3"), false)
  assert.equal(isEmojiMenuTrigger("y"), false)

  const open = query("Hello :|")
  assert.ok(open)
  assert.equal(open.from, 6)
  assert.equal(open.to, 7)
  assert.ok(open.options.length > 100)
  assert.ok(open.options.every((option) => option.label.startsWith(":")))
  assert.ok(open.options.every((option) => option.label.endsWith(":")))
})

test("emoji menu filters by the query after :", () => {
  const result = query(":jo|")
  assert.ok(result)
  assert.equal(result.from, 0)
  assert.equal(result.to, 3)
  assert.ok(result.options.some((option) => option.label === ":joy:"))
  const joy = result.options.find((option) => option.label === ":joy:")
  assert.equal(joy?.detail, "😂")
  assert.equal(joy?.apply, ":joy:")
})

test("emoji menu stays closed for URLs, times, and finished shortcodes", () => {
  assert.equal(query("https:|"), null)
  assert.equal(query("12:|"), null)
  assert.equal(query(":joy:|"), null)
})

test("emoji menu stays closed inside fenced code", () => {
  assert.equal(query("```\n:jo|\n```"), null)
})

test("emoji catalog includes HackMD aliases", () => {
  assert.ok(
    emojiMenuCompletions.some((option) => option.label === ":radioactive_sign:")
  )
})

test("emoji search matches descriptions, tags, glyphs and shortcode aliases", () => {
  for (const [text, label] of [
    ["tears of joy", ":joy:"],
    ["happy", ":grinning:"],
    ["😂", ":joy:"],
    ["radioactive_sign", ":radioactive_sign:"],
    ["-1", ":-1:"],
  ])
    assert.equal(query(":" + text + "|")?.options[0]?.label, label)
})
