import assert from "node:assert/strict"
import { test } from "node:test"

import { CompletionContext } from "@codemirror/autocomplete"
import { markdown } from "@codemirror/lang-markdown"
import { ensureSyntaxTree } from "@codemirror/language"
import { EditorState, type Transaction } from "@codemirror/state"

import {
  isSlashMenuTrigger,
  markdownSlashCompletion,
  slashCommandPlaceholderDecorations,
  slashCommandPlaceholderText,
  slashMenuCompletions,
  slashMenuLanguageData,
  slashMenuOpenImage,
} from "../lib/markdown-slash-menu"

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
  return markdownSlashCompletion(new CompletionContext(state, pos, false))
}

test("to-do insertion requires the experiment and a line start", () => {
  const hasTodo = (doc: string, enabled: boolean) => {
    const { state, pos } = stateAt(doc)
    const result = markdownSlashCompletion(new CompletionContext(state, pos, false), enabled)
    return result?.options.some(option => option.label === "/todo")
  }
  assert.ok(hasTodo("/to|", true))
  assert.ok(!hasTodo("/to|", false))
  assert.ok(!hasTodo("text /to|", true))
})

const applyAt = (doc: string, label: string) => {
  const completion = slashMenuCompletions.find((option) => option.label === label)
  assert.ok(completion)
  assert.equal(typeof completion.apply, "function")
  if (typeof completion.apply !== "function") {
    throw new Error(`missing apply for ${label}`)
  }

  const { state: initial, pos } = stateAt(doc)
  const slashFrom = initial.doc.toString().lastIndexOf("/", pos - 1)
  assert.ok(slashFrom >= 0)
  const editor = {
    state: initial,
    dispatch(transaction: Transaction) {
      this.state = transaction.state
    },
  }
  completion.apply(editor as never, completion, slashFrom, pos)
  return editor.state
}

test("slash menu opens after whitespace and at line start", () => {
  assert.equal(isSlashMenuTrigger(""), true)
  assert.equal(isSlashMenuTrigger(" "), true)
  assert.equal(isSlashMenuTrigger("("), true)
  assert.equal(isSlashMenuTrigger("a"), false)
  assert.equal(isSlashMenuTrigger("/"), false)

  const open = query("Hello /|")
  assert.ok(open)
  assert.equal(open.from, 6)
  assert.equal(open.to, 7)
  assert.ok(open.options.length >= 20)
  assert.ok(open.options.every((option) => option.label.startsWith("/")))

  assert.equal(query("https://|"), null)
  assert.equal(query("path/to|"), null)
})

test("slash menu filters by the query after /", () => {
  const result = query("/bol|")
  assert.ok(result)
  assert.equal(result.from, 0)
  assert.equal(result.to, 4)
  assert.ok(result.options.some((option) => option.label === "/bold"))
})

test("slash menu stays closed inside fenced code", () => {
  assert.equal(query("```\n/|"), null)
  assert.equal(query("```js\nconst x = 1\n/|\n```"), null)
})

test("picking bold replaces the slash query with a snippet", () => {
  const state = applyAt("/bol|", "/bold")
  assert.equal(state.doc.toString(), "****")
  assert.equal(state.selection.main.head, 2)
})

test("picking time inserts a timed quote", () => {
  const state = applyAt("/|", "/time")
  assert.match(state.doc.toString(), /^> \[time=.+\]\n$/)
})

test("empty caret lines show the slash command placeholder", () => {
  assert.equal(slashCommandPlaceholderText, 'type "/" to see commands')

  const empty = EditorState.create({
    doc: "",
    selection: { anchor: 0 },
  })
  assert.equal(slashCommandPlaceholderDecorations(empty).size, 1)

  const blankLine = EditorState.create({
    doc: "Hello\n\nWorld",
    selection: { anchor: 6 },
  })
  assert.equal(slashCommandPlaceholderDecorations(blankLine).size, 1)

  const filled = EditorState.create({
    doc: "Hello\n\nWorld",
    selection: { anchor: 1 },
  })
  assert.equal(slashCommandPlaceholderDecorations(filled).size, 0)

  const selected = EditorState.create({
    doc: "\n",
    selection: { anchor: 0, head: 1 },
  })
  assert.equal(slashCommandPlaceholderDecorations(selected).size, 0)
})

test("picking image opens the upload handler and clears the slash query", async () => {
  let opened = 0
  const completion = slashMenuCompletions.find((option) => option.label === "/image")
  assert.ok(completion)
  assert.equal(typeof completion.apply, "function")
  if (typeof completion.apply !== "function") return

  const { pos } = stateAt("/image|")
  const editor = {
    state: EditorState.create({
      doc: "/image",
      selection: { anchor: pos },
      extensions: [
        markdown(),
        slashMenuOpenImage.of(() => {
          opened += 1
        }),
      ],
    }),
    dispatch(transaction: Transaction) {
      this.state = transaction.state
    },
  }
  completion.apply(editor as never, completion, 0, pos)
  await Promise.resolve()
  assert.equal(editor.state.doc.toString(), "")
  assert.equal(opened, 1)
})

test("slash completion stays active across edits and reads the current experiment", () => {
  let enabled = false
  const initial = EditorState.create({
    doc: "/",
    extensions: [slashMenuLanguageData(() => enabled)],
  })
  const source = (state: EditorState) =>
    state.languageDataAt<typeof markdownSlashCompletion>("autocomplete", state.doc.length)[0]
  const labels = (state: EditorState) =>
    source(state)(new CompletionContext(state, state.doc.length, false))?.options.map(item => item.label)
  assert.ok(labels(initial)?.includes("/bold"))
  assert.ok(!labels(initial)?.includes("/todo"))
  enabled = true
  const typed = initial.update({ changes: { from: 1, insert: "to" } }).state
  assert.equal(source(initial), source(typed))
  assert.ok(labels(typed)?.includes("/todo"))
})
