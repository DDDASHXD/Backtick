import assert from "node:assert/strict"
import { test } from "node:test"

import { hasQuickNoteText, parseQuickNoteDraft } from "../lib/quick-note"

test("untouched, whitespace-only, and tag-only quick notes aren't saved", () => {
  const draft = { workspace: "personal", content: "", tags: [] }

  assert.equal(hasQuickNoteText(draft.content), false)
  assert.equal(parseQuickNoteDraft(draft), null)
  assert.equal(parseQuickNoteDraft({ ...draft, content: "\n  ", title: "\t" }), null)
  assert.equal(parseQuickNoteDraft({ ...draft, tags: ["idea"] }), null)
})

test("a title or Markdown alone can save a draft with its original text and tags", () => {
  const draft = { workspace: "personal", tags: ["idea"] }
  const titleOnly = { ...draft, content: "", title: "Shopping list" }
  const markdownOnly = { ...draft, content: "# Shopping list\n\n- Bread" }

  assert.deepEqual(parseQuickNoteDraft(titleOnly), titleOnly)
  assert.deepEqual(parseQuickNoteDraft(markdownOnly), { ...markdownOnly, title: undefined })
  assert.ok(parseQuickNoteDraft({ ...titleOnly, title: "Untitled" }))
})

test("quick-note creation rejects malformed or oversized edits", () => {
  const draft = { workspace: "personal", content: "Hello", tags: [] }

  assert.equal(parseQuickNoteDraft(null), null)
  assert.equal(parseQuickNoteDraft({ ...draft, workspace: { slug: "personal" } }), null)
  assert.equal(parseQuickNoteDraft({ ...draft, tags: [1] }), null)
  assert.equal(parseQuickNoteDraft({ ...draft, title: null }), null)
  assert.equal(parseQuickNoteDraft({ ...draft, content: "a".repeat(500_001) }), null)
})
