import assert from "node:assert/strict"
import { test } from "node:test"

import { listFolderSiteContents } from "../lib/folder-site"
import {
  canonicalNotePublicPath,
  notePublicPath,
  publicFolderPath,
  publicationSite,
} from "../lib/paths"
import { buildReaderSite, readerNeighbors } from "../lib/reader-site"
import type { FolderRecord, NoteRecord } from "../lib/types"

const now = "2026-12-01T00:00:00.000Z"

const folder = (
  id: string,
  patch: Partial<FolderRecord> = {},
): FolderRecord => ({
  id,
  workspaceId: "workspace",
  parentId: null,
  name: id,
  slug: id,
  siteSlug: null,
  siteIndexNoteId: null,
  publishedAt: null,
  createdAt: now,
  updatedAt: now,
  deletedAt: null,
  ...patch,
})

const note = (id: string, patch: Partial<NoteRecord> = {}): NoteRecord => ({
  id,
  workspaceId: "workspace",
  folderId: null,
  quick: false,
  title: id,
  tags: [],
  createdBy: "author",
  createdAt: now,
  updatedAt: now,
  deletedAt: null,
  revision: 1,
  shareSlug: null,
  shareView: "view",
  readPermission: "owner",
  writePermission: "owner",
  commentsEnabled: false,
  publicationCommentsEnabled: false,
  published: true,
  publicationSlug: id,
  publicationDescription: "",
  publicationCover: null,
  publicationTopics: [],
  publishedAt: now,
  ...patch,
})

test("folder site inventory shows drafts and conflicting notes without giving them public URLs", () => {
  const root = folder("docs")
  const section = folder("field-notes", { parentId: root.id, name: "Field Notes", slug: "café notes" })
  const separate = folder("nested", { parentId: section.id, siteSlug: "nested", siteOffline: true })
  const removed = folder("removed", { parentId: root.id, deletedAt: now })
  const { entries, sites, folders } = listFolderSiteContents(root, [root, section, separate, removed], [
    note("draft", { folderId: root.id, published: false, shareSlug: "direct-link" }),
    note("collision", { folderId: root.id, publicationSlug: section.slug }),
    note("duplicate-1", { folderId: section.id, publicationSlug: "duplicate" }),
    note("duplicate-2", { folderId: section.id, publicationSlug: "duplicate" }),
    note("visible", { folderId: section.id, publicationTitle: "Public title" }),
    note("deleted-note", { folderId: root.id, deletedAt: now }),
    note("in-deleted-folder", { folderId: removed.id }),
    note("owned-by-nested", { folderId: separate.id }),
  ])
  assert.deepEqual(folders.map(({ id }) => id), [root.id, section.id])
  assert.deepEqual(entries.map(({ note }) => note.id).sort(), ["collision", "draft", "duplicate-1", "duplicate-2", "visible"])
  assert.deepEqual(entries.filter(({ path }) => path).map(({ path, title }) => [path, title]), [
    ["/caf%C3%A9%20notes/visible", "Public title"],
  ])
  assert.deepEqual(sites.map(({ label }) => label), ["Field Notes / nested"])
})

test("standalone publications encode slug segments and reject broken ancestry", () => {
  const tree = [
    folder("plain"),
    folder("legacy", { parentId: "plain", siteSlug: "not-yet-published" }),
    folder("deleted", { deletedAt: now }),
    folder("under-deleted", { parentId: "deleted" }),
    folder("orphan", { parentId: "missing" }),
    folder("loop-a", { parentId: "loop-b" }),
    folder("loop-b", { parentId: "loop-a" }),
  ]

  assert.equal(notePublicPath(tree, note("read me/#")), "/p/read%20me%2F%23")
  assert.equal(
    notePublicPath(tree, note("page", { folderId: "legacy" })),
    "/p/page",
  )
  for (const folderId of ["missing", "orphan", "under-deleted", "loop-a"]) {
    assert.equal(
      notePublicPath(tree, note("page", { folderId })),
      null,
      folderId,
    )
  }
  assert.equal(notePublicPath(tree, note("draft", { published: false })), null)
  assert.equal(
    notePublicPath(tree, note("empty", { publicationSlug: null })),
    null,
  )
})

test("site routes use the nearest boundary, preserve offline ownership, and canonicalize the index", () => {
  const site = folder("site", {
    siteSlug: "Field guide",
    publishedAt: now,
    siteIndexNoteId: "home",
  })
  const section = folder("section", { parentId: site.id, slug: "café notes" })
  const nested = folder("nested", {
    parentId: section.id,
    siteSlug: "nested-guide",
    publishedAt: now,
  })
  const offline = folder("offline", {
    parentId: site.id,
    siteSlug: "reserved",
    siteOffline: true,
  })
  const legacy = folder("legacy", { parentId: site.id, siteSlug: "old-draft" })
  const tree = [offline, section, legacy, nested, site]
  const index = note("home", { folderId: section.id })

  assert.equal(
    publicFolderPath(tree, site, section.id),
    "/p/Field%20guide/caf%C3%A9%20notes",
  )
  assert.equal(
    notePublicPath(tree, index),
    "/p/Field%20guide/caf%C3%A9%20notes/home",
  )
  assert.equal(canonicalNotePublicPath(tree, index), "/p/Field%20guide")
  assert.equal(publicFolderPath(tree, site, nested.id), null)
  assert.equal(publicFolderPath(tree, site, offline.id), null)
  assert.equal(publicFolderPath(tree, nested, section.id), null)
  assert.equal(publicationSite(tree, nested.id), nested)
  assert.equal(
    notePublicPath(tree, note("page", { folderId: nested.id })),
    "/p/nested-guide/page",
  )
  assert.equal(publicationSite(tree, offline.id), offline)
  assert.equal(
    notePublicPath(tree, note("page", { folderId: offline.id })),
    null,
  )
  assert.equal(
    notePublicPath(tree, note("page", { folderId: legacy.id })),
    "/p/Field%20guide/legacy/page",
  )
})

test("reader navigation counts and orders eligible pages only, excluding the index from listings", () => {
  const site = folder("site", {
    siteSlug: "guide",
    publishedAt: now,
    siteIndexNoteId: "index",
  })
  const tree = [
    folder("empty", { parentId: site.id }),
    folder("chapter-10", { parentId: site.id, name: "Section 10" }),
    folder("chapter-2", { parentId: site.id, name: "Section 2" }),
    folder("subsection", { parentId: "chapter-2" }),
    folder("deleted", { parentId: site.id, deletedAt: now }),
    folder("nested", {
      parentId: site.id,
      siteSlug: "nested-guide",
      publishedAt: now,
    }),
    folder("offline", {
      parentId: site.id,
      siteSlug: "offline-guide",
      siteOffline: true,
    }),
    folder("offline-child", { parentId: "offline" }),
    site,
  ]
  const pages = [
    note("root-10", { folderId: site.id, title: "Page 10" }),
    note("root-2", {
      folderId: site.id,
      title: "page 2",
      publicationDescription: "Start here",
    }),
    note("index", { folderId: site.id }),
    note("draft", { folderId: "empty", published: false }),
    note("no-slug", { folderId: "empty", publicationSlug: null }),
    note("deleted-note", { folderId: site.id, deletedAt: now }),
    note("deleted-folder-note", { folderId: "deleted" }),
    note("nested-site-note", { folderId: "nested" }),
    note("offline-site-note", { folderId: "offline-child" }),
    note("standalone"),
    note("chapter-10-page", { folderId: "chapter-10" }),
    note("chapter-2-page", { folderId: "subsection" }),
  ]
  const { root, branchesById, ordered } = buildReaderSite({
    site,
    folders: tree,
    pages,
    indexId: "index",
  })

  assert.equal(root.pageCount, 4)
  assert.deepEqual(
    root.pages.map((page) => page.id),
    ["root-2", "root-10"],
  )
  assert.equal(root.pages[0].description, "Start here")
  assert.deepEqual(
    root.branches.map(({ id, pageCount }) => [id, pageCount]),
    [
      ["empty", 0],
      ["chapter-2", 1],
      ["chapter-10", 1],
    ],
  )
  assert.deepEqual([...branchesById.keys()].sort(), [
    "chapter-10",
    "chapter-2",
    "empty",
    "site",
    "subsection",
  ])
  assert.deepEqual(
    ordered.map(({ id, href }) => [id, href]),
    [
      ["index", "/p/guide"],
      ["root-2", "/p/guide/root-2"],
      ["root-10", "/p/guide/root-10"],
      ["chapter-2-page", "/p/guide/chapter-2/subsection/chapter-2-page"],
      ["chapter-10-page", "/p/guide/chapter-10/chapter-10-page"],
    ],
  )
  assert.deepEqual(readerNeighbors(ordered, "index"), {
    previous: undefined,
    next: ordered[1],
  })
  assert.deepEqual(readerNeighbors(ordered, "root-10"), {
    previous: ordered[1],
    next: ordered[3],
  })
  assert.deepEqual(readerNeighbors(ordered, "chapter-10-page"), {
    previous: ordered[3],
    next: undefined,
  })
  assert.deepEqual(readerNeighbors(ordered, "offline-site-note"), {})
})

test("a site with no eligible pages keeps browsable folders without adding them to the page sequence", () => {
  const site = folder("empty-site", { siteSlug: "empty", publishedAt: now })
  const section = folder("section", { parentId: site.id, slug: "field notes" })
  const nested = folder("subsection", { parentId: section.id })
  const { root, ordered } = buildReaderSite({
    site,
    folders: [site, section, nested],
    pages: [],
  })
  assert.equal(root.pageCount, 0)
  assert.equal(root.branches[0].branches[0].href, "/p/empty/field%20notes/subsection")
  assert.deepEqual(ordered, [
    { id: site.id, title: site.name, href: "/p/empty" },
  ])
})
