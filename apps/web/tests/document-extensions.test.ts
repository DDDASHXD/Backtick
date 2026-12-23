import { onDocument, filterDocument } from "../lib/plugins/documents"
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  registerDocument,
  encodeDocument,
  resolveDocument,
  summarizeDocument,
  renderPublic,
  exportDocument,
} from "../lib/plugins/documents"
import { attachRoom, watchRoom } from "../lib/plugins/rooms"
import { matchMount } from "../lib/plugins/mounts"
import type { NoteDocument } from "../lib/types"
import type { CollabSession } from "../lib/collab/provider"
import { manifest } from "../lib/plugins/manifest"
import * as Y from "yjs"
import {
  hydrateNoteDocument,
  markdownState,
  encodeYjsState,
} from "../lib/collab/document-state"

test("typed records round-trip, project, guard identity, and survive provider removal", async (t) => {
  const ctx = {
    id: "doc",
    workspaceId: "workspace",
    actor: { id: "actor" },
    type: "test.docs:entry",
  }
  const close = registerDocument(ctx.type, {
    create: ({ actor, id }) => ({ author: actor?.id, id }),
    patch: ({ previous, data }) => ({
      ...(previous as object),
      ...(data as object),
    }),
    search: ({ data }) => "index " + JSON.stringify(data),
    summary: ({ actor }) => ({ title: "Title " + actor?.id }),
    resolve: ({ note }) => ({
      id: "override",
      title: note.title + " resolved",
    }),
    renderPublic: ({ surface, actor }) =>
      surface + ":" + (actor?.id ?? "guest"),
    export: ({ note }) => new Response("export " + note.title),
  })
  t.after(close)
  const saved = await encodeDocument(ctx, null, "create")
  assert.deepEqual(saved.documentData, { author: "actor", id: "doc" })
  const patch = await encodeDocument(
    ctx,
    { values: [1, 2] },
    "patch",
    saved.documentData,
  )
  assert.match(patch.documentSearch, /values/)
  assert.deepEqual(await encodeDocument(ctx, patch.content, "import"), patch)
  const note = {
    ...ctx,
    ...patch,
    documentType: ctx.type,
    title: "Original",
  } as unknown as NoteDocument
  assert.equal((await summarizeDocument(note, ctx.actor)).title, "Title actor")
  const resolved = await resolveDocument(note, ctx.actor)
  assert.equal(resolved.id, ctx.id)
  assert.equal(resolved.title, "Original resolved")
  assert.equal(await renderPublic(note, null, "publish"), "publish:guest")
  assert.equal(
    await (await exportDocument(note, ctx.actor)).text(),
    "export Original",
  )
  close()
  await assert.rejects(encodeDocument(ctx, {}, "patch"), /unavailable/)
  assert.equal(await (await exportDocument(note, null)).text(), patch.content)
  assert.equal(
    await renderPublic({ ...note, documentType: undefined }, null, "share"),
    undefined,
  )
})
test("document types require instance client and server entries", () => {
  const input = {
    id: "test.docs",
    name: "Test",
    version: "1.0.0",
    author: "Test",
    license: "MIT",
    description: "",
    apiVersion: 3,
    documents: [{ id: "entry", label: "Entry" }],
  }
  assert.equal(manifest.safeParse(input).success, false)
  assert.ok(
    manifest.parse({
      ...input,
      scopes: ["instance"],
      client: true,
      server: true,
    }),
  )
})
test("sidecar maps survive a Markdown edit and stale cleanup cannot detach a new session", () => {
  const doc = new Y.Doc()
  doc.getMap("test.docs").set("value", 42)
  const observed: unknown[] = []
  const stop = watchRoom("id", (session) => observed.push(session?.doc))
  const old = attachRoom("id", { doc } as CollabSession)
  const next = new Y.Doc()
  hydrateNoteDocument(next, {
    yjsState: markdownState({ yjsState: encodeYjsState(doc) }, "edited"),
  })
  const detach = attachRoom("id", { doc: next } as CollabSession)
  old()
  assert.equal(next.getMap("test.docs").get("value"), 42)
  detach()
  stop()
  assert.deepEqual(observed, [undefined, doc, next, undefined])
  doc.destroy()
  next.destroy()
})
test("public prefix exceptions allow the next match or the host", () => {
  const root = { _id: "a", m: { mounts: ["/"], passThrough: ["/w"] } }
  assert.equal(matchMount("/w/test", [root]), "")
  assert.equal(
    matchMount("/w/test", [root, { _id: "b", m: { mounts: ["/w/test"] } }]),
    "b",
  )
  assert.equal(matchMount("/welcome", [root]), "a")
})

test("document filters compose asynchronously and dispose independently", async (t) => {
  const ctx = {
    id: "doc",
    workspaceId: "workspace",
    actor: { id: "actor" },
    type: "markdown",
  }
  const first = onDocument(
    "search",
    async (value, context) => value + "-" + context.actor?.id,
  )
  const second = onDocument("search", (value) => value + "!")
  t.after(first)
  t.after(second)
  assert.equal(await filterDocument("search", "result", ctx), "result-actor!")
  first()
  assert.equal(await filterDocument("search", "result", ctx), "result!")
})
