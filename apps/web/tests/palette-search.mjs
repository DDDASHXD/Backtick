import { test } from "node:test"
import assert from "node:assert/strict"
import { indexPalette, searchPalette, workspaceEntries } from "../lib/actions/palette.ts"

test("only current notes are eligible, including when merging Meilisearch hits", () => {
  const workspaces = ["one", "two"].map((slug) => ({ slug, name: slug, id: slug }))
  const tree = (id) => ({
    folders: [],
    notes: [
      { id, title: "Import Media", tags: [] },
      { id: "gone", deletedAt: "today" },
    ],
  })
  const entries = workspaceEntries(
    { workspaces, trees: { one: tree("1"), two: tree("2") } },
    "one",
    {}
  )
  assert.deepEqual(
    entries.map((entry) => entry.id),
    ["workspace:one", "note:1", "workspace:two"]
  )
  const index = indexPalette(entries)
  assert.equal(searchPalette(index, "mdi")[0].title, "Import Media")
  const hits = searchPalette(
    index,
    "mdi",
    ["note:1", "note:2"].map((id) => ({ id, score: 1, excerpt: { match: "Media" } }))
  )
  assert.equal(hits.length, 1)
  assert.equal(hits[0].excerpt.match, "Media")
  assert.equal(searchPalette(index, "medai")[0].title, "Import Media")
  assert.equal(searchPalette(index, "two")[0].args[0], "/w/two")
})
