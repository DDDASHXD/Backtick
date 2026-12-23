import assert from "node:assert/strict"
import { test } from "node:test"

import { cleanEditedNoteTags, maxNoteTagLength, maxNoteTags } from "../lib/note-tags"
import {
  defaultNotePreferences,
  filterWorkspaceNotes,
  groupWorkspaceNotes,
  sortSidebarTags,
  tagsForNotes,
} from "../lib/workspace-notes"

const date = (day: number) => new Date(Date.UTC(2026, 11, day)).toISOString()
const note = (id: string, title: string, tags: string[], created: number, updated: number) => ({
  id,
  title,
  tags,
  createdAt: date(created),
  updatedAt: date(updated),
})

const notes = [
  note("a", "Item 10", ["roadmap", "design"], 1, 5),
  note("b", "Item 2", ["design", "design"], 2, 4),
  note("c", "Plain", [], 3, 7),
  note("d", "Named tag", ["Untagged"], 4, 6),
]

test("sidebar tags sort by note count, then name", () => {
  assert.deepEqual(
    sortSidebarTags([
      ["pasta", 2],
      ["fisk", 3],
      ["brød", 1],
      ["nemt", 3],
      ["burger", 2],
    ]),
    [
      ["fisk", 3],
      ["nemt", 3],
      ["burger", 2],
      ["pasta", 2],
      ["brød", 1],
    ],
  )
})

test("tag counts use the current view, count each note once, and retain active zero-count filters", () => {
  assert.deepEqual(tagsForNotes(notes, ["missing"]), [
    { tag: "design", count: 2 },
    { tag: "missing", count: 0 },
    { tag: "roadmap", count: 1 },
    { tag: "Untagged", count: 1 },
    { tag: null, count: 1 },
  ])
})

test("tag filtering supports AND, OR, and a distinct Untagged choice", () => {
  assert.deepEqual(filterWorkspaceNotes(notes, ["design", "roadmap"], "and"), [notes[0]])
  assert.deepEqual(filterWorkspaceNotes(notes, ["design", null], "or"), notes.slice(0, 3))
  assert.deepEqual(filterWorkspaceNotes(notes, ["design", null], "and"), [])
  assert.deepEqual(filterWorkspaceNotes(notes, ["Untagged"], "or"), [notes[3]])
  assert.equal(filterWorkspaceNotes(notes, [], "and"), notes)
})

test("first-tag and all-tags grouping handle duplicates and keep truly untagged notes separate", () => {
  const first = groupWorkspaceNotes(notes, defaultNotePreferences)
  assert.deepEqual(
    first.map(({ tag }) => tag),
    ["Untagged", "roadmap", "design", null]
  )
  assert.deepEqual(first.find(({ tag }) => tag === "design")?.notes, [notes[1]])
  assert.equal(new Set(first.map(({ key }) => key)).size, first.length)

  const all = groupWorkspaceNotes(notes, { ...defaultNotePreferences, grouping: "all-tags" })
  assert.deepEqual(all.find(({ tag }) => tag === "design")?.notes, notes.slice(0, 2))
})

test("group order and note sorting are independent of each other and of the layout", () => {
  const all = groupWorkspaceNotes(notes, {
    ...defaultNotePreferences,
    layout: "list",
    grouping: "all-tags",
    groupOrder: "name",
    groupDirection: "desc",
    sortBy: "title",
    sortDirection: "asc",
  })
  assert.deepEqual(
    all.map(({ tag }) => tag),
    ["Untagged", "roadmap", "design", null]
  )
  assert.deepEqual(all.find(({ tag }) => tag === "design")?.notes, [notes[1], notes[0]])

  const recentlyUsed = groupWorkspaceNotes(notes, {
    ...defaultNotePreferences,
    groupDirection: "asc",
    sortBy: "created",
  })
  assert.deepEqual(
    recentlyUsed.map(({ tag }) => tag),
    ["design", "roadmap", "Untagged", null]
  )

  const ungrouped = groupWorkspaceNotes(notes, {
    ...defaultNotePreferences,
    grouping: "none",
    sortBy: "created",
  })
  assert.deepEqual(
    ungrouped.map(({ key }) => key),
    ["all"]
  )
  assert.deepEqual(
    ungrouped[0].notes.map(({ id }) => id),
    ["d", "c", "b", "a"]
  )
  assert.deepEqual(
    notes.map(({ id }) => id),
    ["a", "b", "c", "d"]
  )
})

test("saving tag edits keeps selected legacy tags and normalizes new names", () => {
  const longTag = "A".repeat(maxNoteTagLength + 1)
  assert.deepEqual(
    cleanEditedNoteTags(
      ["Imported", longTag, "  New  ", "new", "  ", "Project X"],
      ["Imported", longTag, "removed"],
      ["Project X"]
    ),
    ["Imported", longTag, "new", "Project X"]
  )
  assert.deepEqual(cleanEditedNoteTags([longTag, longTag.slice(0, -1)], []), [
    "a".repeat(maxNoteTagLength),
  ])
  assert.deepEqual(cleanEditedNoteTags([], ["removed"]), [])
})

test("adding a new tag never makes the note lose existing tags at or above the limit", () => {
  const existing = Array.from({ length: maxNoteTags + 1 }, (_, index) => `old-${index}`)
  assert.deepEqual(cleanEditedNoteTags(["new", ...existing], existing), existing)
  const retained = existing.slice(0, maxNoteTags - 1)
  assert.deepEqual(cleanEditedNoteTags([...retained, "new", "extra"], existing), [
    ...retained,
    "new",
  ])
})
