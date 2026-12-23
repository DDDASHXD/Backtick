// Set up AsyncLocalStorage as Next does before loading its request APIs.
import "next/dist/server/node-environment-baseline.js"

import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { ObjectId } from "mongodb"
import { createRequestStoreForAPI } from "next/dist/server/async-storage/request-store.js"
import { workAsyncStorage, type WorkStore } from "next/dist/server/app-render/work-async-storage.external.js"
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external.js"
import { NextRequest } from "next/server"
import { renderToStaticMarkup } from "react-dom/server"

import { GET as getAppearance, PATCH as patchAppearance } from "../app/api/account/appearance/route"
import { GET as getIdentityImage } from "../app/api/identity-images/[kind]/[ownerId]/[imageId]/route"
import { PATCH as patchIdentityImage } from "../app/api/identity-images/[kind]/[ownerId]/route"
import { GET, PATCH, POST as createQuickNote } from "../app/api/notes/[noteId]/route"
import { GET as getImage } from "../app/api/uploads/[id]/route"
import { POST as postImage } from "../app/api/uploads/route"
import { GET as checkSiteAddress } from "../app/api/workspaces/[workspace]/folders/[folderId]/address/route"
import PublicPage, { generateMetadata } from "../app/p/[site]/[[...path]]/page"
import { POST as readNotification } from "../app/api/notifications/read/route"
import { annotations } from "../lib/server/annotations"
import { activityRecipients } from "../lib/server/push"
import { runReminders } from "../lib/server/todo-reminders"
import { getNotificationInbox } from "../lib/server/notifications"
import { formatTodo } from "../lib/todos"
import { writeExperimental } from "../lib/db"
import { encodeSession, SESSION_COOKIE } from "../lib/cookie"
import {
  getClient,
  getDb,
  readImageUploadLimit,
  readInstanceStorage,
  readInstanceStorageForDestination,
  writeInstanceStorage,
  type CommentDoc,
  type FolderDoc,
  type MembershipDoc,
  type NoteDoc,
  type PublicationDoc,
  type SessionDoc,
  type UploadDoc,
  type UserDoc,
  type WorkspaceDoc,
} from "../lib/db"
import { identityImagePath } from "../lib/identity-image-path"
import { bytesPerMb } from "../lib/image-upload-limit"
import { defaultPersonalAppearance } from "../lib/personal-appearance"
import { removeStoredImage, selectImageWriteConfig } from "../lib/server/image-storage"
import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider"
import WebSocket from "ws"
import { createCollabServer } from "../lib/collab/server"
import { setCollabRuntime } from "../lib/collab/runtime"
import { signCollabToken } from "../lib/collab/token"
import { sharing, internalLinks } from "../lib/server/sharing"
import { mentionReaders, pendingMentions, runMentions } from "../lib/server/mentions"
import { grantNote } from "../lib/server/grants"
import { newNoteDocument } from "../lib/server/new-note"
import {
  canReadUpload,
  canWriteFromContext,
  loadDiscussionNote,
  loadPostingNote,
} from "../lib/server/note-surfaces"
import { withPublicAddressLock } from "../lib/server/publication-lock"
import { getComments, getSharedNote, resolvePublic } from "../lib/server/queries"
import { encryptS3Credentials, s3LocationId } from "../lib/server/s3-config"
import { changeInstanceStorage, saveImageUploadLimit } from "../lib/server/storage-actions"
import { addCommentFor, createNoteFor, deleteCommentFor, publishFolderFor, unpublishFolderFor } from "../lib/server/store"

const now = new Date("2026-12-01T00:00:00Z")
const published = (
  slug: string,
  patch: Partial<PublicationDoc> = {},
): PublicationDoc => ({
  status: "published",
  slug,
  description: "",
  coverPath: null,
  topics: [],
  publishedAt: now,
  ...patch,
})

const user = (name: string): UserDoc => ({
  _id: new ObjectId(),
  name,
  email: `${name}@example.test`,
  passwordHash: "not-a-login-fixture",
  role: "member",
  disabled: false,
  createdAt: now,
})

const workspaceId = new ObjectId()
const author = user("author")
const outsider = user("outsider")
const member = user("member")
const manager = user("manager")
const instanceAdmin = { ...user("instance-admin"), role: "admin" as const }
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2S8AAAAASUVORK5CYII=", "base64")

const imageForm = (fields: Record<string, string> = {}, size = png.length) => {
  const form = new FormData()
  const bytes = Buffer.alloc(size)
  png.copy(bytes)
  form.set("file", new File([bytes], "test.png", { type: "image/png" }))
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return form
}

const requestScope = <T>(request: NextRequest, action: () => T) => {
  const { pathname, search } = request.nextUrl
  const requestStore = createRequestStoreForAPI(
    request, { pathname, search }, { tags: [], expirationsByCacheKind: new Map() },
    undefined, undefined, undefined,
  )
  // Revalidation is queued but not flushed; these tests do not serve a Next cache.
  const workStore = { route: pathname, incrementalCache: {} } as WorkStore
  return workAsyncStorage.run(workStore, () => workUnitAsyncStorage.run(requestStore, action))
}

const folder = (slug: string, patch: Partial<FolderDoc> = {}): FolderDoc => ({
  _id: new ObjectId(),
  workspaceId,
  parentId: null,
  name: slug,
  slug,
  siteSlug: null,
  siteIndexNoteId: null,
  publishedAt: null,
  deletedAt: null,
  createdAt: now,
  updatedAt: now,
  ...patch,
})

const page = (
  slug: string,
  folderId: ObjectId | null,
  patch: Partial<NoteDoc> = {},
): NoteDoc => ({
  ...newNoteDocument(new ObjectId(), workspaceId, author._id, folderId),
  title: slug,
  publication: published(slug),
  ...patch,
})

const upload = (noteId: ObjectId | null, userId = author._id): UploadDoc => ({
  _id: new ObjectId(),
  noteId,
  userId,
  contentType: "image/png",
  createdAt: now,
})

const uploadPath = (file: UploadDoc) => `/api/uploads/${file._id.toHexString()}`
const route = (address: string) => resolvePublic(address.split("/"))

const scratchMongoUri = (databaseName: string) => {
  const credentials = new URL(
    process.env.BACKTICK_TEST_MONGO_URI ??
      "mongodb://whackmd:whackmd@127.0.0.1:27017",
  )
  assert.equal(
    credentials.protocol,
    "mongodb:",
    "Tests require a local MongoDB URI",
  )
  assert.ok(
    ["127.0.0.1:27017", "localhost:27017", "[::1]:27017"].includes(
      credentials.host,
    ),
    "Tests only connect to a loopback MongoDB on port 27017",
  )
  // Use only the host and credentials. Do not accept a caller's database or
  // connection options that could redirect the client to another server.
  const uri = new URL(`mongodb://${credentials.host}/${databaseName}`)
  uri.username = credentials.username
  uri.password = credentials.password
  uri.search =
    "authSource=admin&directConnection=true&serverSelectionTimeoutMS=3000"
  return uri.href
}

test(
  "Mongo-backed publication and sharing contexts",
  { timeout: 20_000 },
  async (t) => {
    const databaseName = `backtick_test_${randomUUID().replaceAll("-", "")}`
    const previousUri = process.env.MONGODB_URI
    process.env.MONGODB_URI = scratchMongoUri(databaseName)
    const client = getClient()
    const scratch = client.db()
    let connected = false
    t.after(async () => {
      try {
        if (connected) await scratch.dropDatabase()
      } finally {
        if (previousUri === undefined) delete process.env.MONGODB_URI
        else process.env.MONGODB_URI = previousUri
        await client.close()
      }
    })

    // Check before getDb() creates any indexes or a test writes any documents.
    assert.equal(scratch.databaseName, databaseName)
    await client.connect()
    connected = true
    const db = await getDb()
    const folders = db.collection<FolderDoc>("folders")
    const notes = db.collection<NoteDoc>("notes")
    const workspace = "folder-site-tests"
    await db.collection<WorkspaceDoc>("workspaces").insertOne({
      _id: workspaceId, name: "Test workspace", slug: workspace, ownerId: manager._id, kind: "team", createdAt: now,
    })
    const testUsers = [author, outsider, member, manager, instanceAdmin]
    await db.collection<UserDoc>("users").insertMany(testUsers)
    await db.collection<MembershipDoc>("memberships").insertMany([
      { _id: new ObjectId(), workspaceId, userId: member._id, role: "member", createdAt: now },
      { _id: new ObjectId(), workspaceId, userId: manager._id, role: "admin", createdAt: now },
    ])
    const expiresAt = new Date(Date.now() + 60_000)
    const sessions = testUsers.map((person) => ({
      _id: new ObjectId(), userId: person._id, expiresAt, createdAt: now,
    }))
    await db.collection<SessionDoc>("sessions").insertMany(sessions)
    const sessionIds = new Map(sessions.map(({ _id, userId }) => [userId.toString(), _id]))
    const request = (path: string, person?: UserDoc, init?: ConstructorParameters<typeof NextRequest>[1]) => {
      const headers = new Headers(init?.headers)
      if (person) {
        const sid = sessionIds.get(person._id.toString())!.toString()
        headers.set("Cookie", `${SESSION_COOKIE}=${encodeSession({ sid, exp: +expiresAt, role: person.role })}`)
      }
      return new NextRequest(`http://localhost:3000${path}`, { ...init, headers })
    }

    const publicPageAsGuest = (props: Parameters<typeof PublicPage>[0]) =>
      requestScope(request("/p"), () => PublicPage(props))

    await t.test("shared folders follow moves, isolate links, and resolve documents within the reader's access", async () => {
      const root = folder("shared-root")
      const child = folder("shared-child", { parentId: root._id })
      const sibling = folder("outside")
      await folders.insertMany([root, child, sibling])
      const source = page("Research", child._id)
      const target = page("Destination", child._id, { documentType: "test.canvas" })
      const other = page("Destination", root._id)
      const privateNote = page("Private", sibling._id, { readPermission: "owner", writePermission: "owner" })
      await notes.insertMany([source, target, other, privateNote])
      const rootId = String(root._id)
      const id = String(source._id)
      const as = <T>(person: UserDoc | undefined, fn: () => T) => requestScope(request("/shared", person), fn)
      const manage = (change: NonNullable<Parameters<typeof sharing>[2]>) =>
        as(manager, () => sharing("folder", rootId, change))
      const recipient = String(outsider._id)
      assert.equal(await as(member, () => sharing("folder", rootId, { recipient, access: "write" })), null)
      await manage({ recipient, access: "read" })
      assert.equal((await grantNote(id, outsider._id, "grant:direct"))?.write, false)
      assert.equal(await grantNote(String(privateNote._id), outsider._id, "grant:direct"), null)
      const resolve = (title: string, key = "grant:direct", targetId?: string) =>
        as(outsider, () => internalLinks(id, key, { title, id: targetId }))
      assert.deepEqual(await resolve("Destination"), { href: "/shared/note/" + target._id })
      assert.ok("error" in await resolve("Missing"))
      assert.equal(await notes.countDocuments({ title: "Missing" }), 0)
      const link = await manage({ recipient: null, access: "write" })
      const context = "grant:" + link?.link?.path.split("/")[3]
      assert.equal((await grantNote(id, null, context))?.write, true)
      assert.equal(await grantNote(id, null, "grant:direct"), null)
      assert.ok("error" in await resolve("Private", context, String(privateNote._id)))
      const choices = await as(undefined, () => internalLinks(id, context))
      assert.ok("items" in choices && choices.items.some(item => item.type === "test.canvas"))
      assert.ok(!choices.items.some(item => item.title === "Private"))
      const created = await as(undefined, () => internalLinks(id, context, { title: "Missing" }))
      assert.deepEqual(await resolve("Missing", context), created)
      const missing = await notes.findOne({ title: "Missing" })
      assert.equal(missing?.content, "# Missing\n")
      assert.ok(missing?.folderId?.equals(child._id))
      assert.equal(await notes.countDocuments({ title: "Missing" }), 1)
      await notes.updateOne({ _id: target._id }, { $set: { title: "Renamed" } })
      assert.deepEqual(await resolve("Destination", "grant:direct", String(target._id)), { href: "/shared/note/" + target._id })
      await manage({ recipient: null, access: "write", rotate: true })
      assert.equal(await grantNote(id, null, context), null)
      assert.equal((await grantNote(id, outsider._id, context))?.write, false)
      await manage({ recipient, access: "write" })
      assert.equal((await grantNote(id, outsider._id, "grant:direct"))?.write, true)
      await folders.updateOne({ _id: child._id }, { $set: { parentId: sibling._id } })
      assert.equal(await grantNote(id, outsider._id, "grant:direct"), null)
      await manage({ recipient, access: "remove" })
      await manage({ recipient: null, access: "remove" })
    })

    await t.test("rotating a link disconnects its live room and rejects the old session on reconnect", async () => {
      const note = page("live-guest", null)
      await notes.insertOne(note)
      const id = String(note._id)
      const manage = (rotate: boolean) => requestScope(request("/shared", manager), () =>
        sharing("note", id, { recipient: null, access: "write", rotate }))
      const access = "grant:" + (await manage(false))?.link?.path.split("/")[3]
      const token = await signCollabToken({ noteId: id, userId: "guest-test", name: "Guest", color: "red", canWrite: true, access })
      const server = await createCollabServer()
      const listener = await server.listen(0, "127.0.0.1")
      const address = listener.address()
      assert.ok(address && typeof address !== "string")
      const url = "ws://127.0.0.1:" + address.port + "/_collab"
      const name = "note:" + id
      const clients: HocuspocusProvider[] = []
      const connect = () => new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Timed out connecting test client")), 5000)
        const finish = (status: string) => {clearTimeout(timer); resolve(status)}
        const socket = new HocuspocusProviderWebsocket({ url, WebSocketPolyfill: WebSocket })
        const client = new HocuspocusProvider({ websocketProvider: socket, name, token,
          onSynced: () => finish("synced"), onAuthenticationFailed: () => finish("denied") })
        clients.push(client)
        client.attach()
      })
      try {
        assert.equal(await connect(), "synced")
        const room = server.hocuspocus.documents.get(name)
        assert.equal(room?.getConnectionsCount(), 1)
        await manage(true)
        assert.equal(room?.getConnectionsCount(), 0)
        assert.equal(await connect(), "denied")
      } finally {
        for (const client of clients) {
          client.destroy()
          client.configuration.websocketProvider.destroy()
        }
        await server.destroy()
        setCollabRuntime(null)
      }
    })

    await t.test("mentions follow named shares and recheck access at delivery", async () => {
      const root = folder("mentions-root")
      const child = folder("mentions-child", { parentId: root._id })
      await folders.insertMany([root, child])
      const content = `hello @(${outsider.email}) @(${member.email})`
      const note = page("mentions", child._id, {
        content, pendingMentions: pendingMentions({ content: "" }, content, 0),
      })
      await notes.insertOne(note)
      const id = String(note._id)
      const recipient = String(outsider._id)
      const manage = (kind: "note" | "folder", access: "read" | "write" | "remove", person: string | null = recipient) =>
        requestScope(request("/shared", manager), () =>
          sharing(kind, kind === "note" ? id : String(root._id), { recipient: person, access }))
      const readers = async () => (await mentionReaders({ id })).map(p => p.name)
      const inbox = db.collection("notifications")
      const mentions = { "event.type": "mention", body: note.title }
      try {
        await manage("note", "read", null)
        assert.deepEqual(await readers(), ["manager", "member"])
        await manage("folder", "read")
        assert.deepEqual(await readers(), ["manager", "member", "outsider"])
        await requestScope(request("/notes", manager), () =>
          annotations(id, { type: "create", anchor: { quote: "hello", from: 0 }, body: `@(${outsider.email})` }))
        const external = { ...mentions, recipientId: outsider._id }
        assert.equal((await inbox.findOne(external))?.event.href, `/shared/note/${id}`)

        await manage("note", "write")
        assert.deepEqual(await readers(), ["manager", "member", "outsider"])
        await notes.updateOne({ _id: note._id }, { $set: { folderId: null } })
        await runMentions(new Date(60000))
        assert.equal(await inbox.countDocuments(external), 2)
        assert.equal((await inbox.findOne({ ...mentions, recipientId: member._id }))?.event.href, `/w/${workspace}/note/${id}`)

        await notes.updateOne({ _id: note._id }, { $set: {
          pendingMentions: pendingMentions({ content: "" }, content, 0),
        } })
        await manage("note", "remove")
        assert.deepEqual(await readers(), ["manager", "member"])
        await runMentions(new Date(60000))
        assert.equal(await inbox.countDocuments(external), 2)
      } finally {
        await inbox.deleteMany(mentions)
      }
    })

    await t.test("workspace annotations keep reactions, replies and permissions separate from public discussion", async () => {
      const note = page("annotated", null, { readPermission: "link", content: "hello" })
      await notes.insertOne(note)
      const noteId = note._id.toString()
      const as = (person: UserDoc, change?: Parameters<typeof annotations>[1]) =>
        requestScope(request("/notes", person), () => annotations(noteId, change))
      const [thread] = await as(manager, { type: "create", anchor: { quote: "hello", from: 0 }, body: "Hi" })
      const id = thread.id
      const messageId = thread.messages[0].id
      await assert.rejects(as(outsider))
      await assert.rejects(as(member, { type: "edit", id, messageId, body: "No" }))
      await assert.rejects(as(member, { type: "delete", id, messageId }))
      assert.deepEqual(await getComments(noteId, "share"), [])
      const react = { type: "react", id, messageId, emoji: "❤️", add: true } as const
      await as(member, react)
      await as(member, react)
      const [both] = await as(manager, react)
      assert.equal(both.messages[0].reactions?.["❤️"]?.length, 2)
      const [one] = await as(member, { ...react, add: false })
      assert.deepEqual(one.messages[0].reactions?.["❤️"], [manager._id.toString()])
      await as(member, { type: "reply", id, body: "Hey" })
      await as(manager, { type: "resolve", id, resolved: true })
      await assert.rejects(as(member, { type: "reply", id, body: "Too late" }))
      await as(member, { type: "resolve", id, resolved: false })
      const [threadWithReplies] = await as(member, { type: "reply", id, body: "Second" })
      const [remaining] = await as(member, {
        type: "delete", id, messageId: threadWithReplies.messages[1].id,
      })
      assert.deepEqual(remaining.messages.map((m) => m.body), ["Hi", "Second"])
      await as(member, { type: "reply", id, body: "Third" })
      assert.deepEqual(await as(manager, { type: "delete", id, messageId }), [])
      assert.deepEqual(await as(member), [])
      await notes.deleteOne({ _id: note._id })
    })

    await t.test("creating from a tag heading saves the exact tag in the current folder", async () => {
      const parent = folder("tagged-notes")
      await folders.insertOne(parent)
      await notes.insertOne(page("tag-example", parent._id, {
        tags: ["Imported Tag"], readPermission: "workspace",
      }))
      for (const tag of ["for testing", "Imported Tag", null]) {
        const result = await requestScope(request("/notes", member), () =>
          createNoteFor(workspace, parent._id.toString(), tag)
        )
        assert.ok(result.ok)
        const saved = await notes.findOne({ _id: new ObjectId(result.id) })
        assert.ok(saved && saved.folderId?.equals(parent._id))
        assert.deepEqual(saved.tags, tag ? [tag] : [])
      }
      await notes.deleteMany({ folderId: parent._id })
      await folders.deleteOne({ _id: parent._id })
    })

    await t.test("workspace activity reaches only other admins and owners of that workspace", async () => {
      const memberships = db.collection<MembershipDoc>("memberships")
      const other = new ObjectId()
      await memberships.insertMany([
        { _id: new ObjectId(), workspaceId: other, userId: author._id, role: "owner", createdAt: now },
        { _id: new ObjectId(), workspaceId: other, userId: instanceAdmin._id, role: "member", createdAt: now },
      ])
      assert.deepEqual(await activityRecipients(workspaceId, member._id), [manager._id])
      assert.deepEqual(await activityRecipients(workspaceId, manager._id), [])
      assert.deepEqual(await activityRecipients(other, member._id), [author._id])
    })

    await t.test("to-do reminders respect the flag, membership and note access and deduplicate", async () => {
      const content = formatTodo({
        title: "Check proofs", done: false, remind: now.toISOString(),
        people: [member, manager, outsider].map(person => person.email),
      })
      const note = page("proofs", null, { content, readPermission: "owner", writePermission: "owner" })
      await notes.insertOne(note)
      const inbox = db.collection("notifications")
      await runReminders(+now)
      assert.equal(await inbox.countDocuments(), 0)
      await writeExperimental("todos", true)
      try {
        await runReminders(+now)
        await runReminders(+now + 60000)
        assert.equal(await inbox.countDocuments(), 1)
        const result = await requestScope(request("/notifications", manager), () => getNotificationInbox())
        assert.equal(result?.unread, 1)
        assert.equal(result?.items[0].event.href, `/w/${workspace}/note/${note._id}`)
        assert.equal(result?.items[0].event.type, "reminder")
        const open = (person: UserDoc) => {
          const req = request("/api/notifications/read", person, {
            method: "POST",
            headers: { "X-Notification-Id": result!.items[0].id },
          })
          return requestScope(req, () => readNotification(req))
        }
        assert.equal((await open(outsider)).status, 404)
        assert.equal(await inbox.countDocuments({ readAt: null }), 1)
        assert.equal((await open(manager)).status, 200)
        assert.equal((await open(manager)).status, 200)
        const after = await requestScope(request("/notifications", manager), () => getNotificationInbox())
        assert.equal(after?.unread, 0)
        assert.ok(after?.items[0].readAt)
        await notes.updateOne({ _id: note._id }, { $set: { readPermission: "workspace" } })
        await runReminders(+now + 120000)
        const memberInbox = await requestScope(request("/notifications", member), () => getNotificationInbox())
        assert.equal(memberInbox?.items[0].event.type, "reminder")
      } finally {
        await writeExperimental("todos", false)
        await notes.deleteOne({ _id: note._id })
      }
    })

    await t.test("account appearance is private and concurrent patches to different settings merge", async () => {
      const path = "/api/account/appearance"
      const userId = author._id.toString()
      const get = async (person?: UserDoc) => {
        const req = request(path, person)
        const res = await requestScope(req, getAppearance)
        assert.equal(res.headers.get("cache-control"), "private, no-store")
        return { status: res.status, body: await res.json() }
      }
      const save = async (body: object, person?: UserDoc, expectedAccount = userId) => {
        const req = request(path, person, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "X-Backtick-Account": expectedAccount },
          body: JSON.stringify(body),
        })
        const res = await requestScope(req, () => patchAppearance(req))
        return { status: res.status, body: await res.json() }
      }

      await db.collection<UserDoc>("users").updateOne({ _id: author._id }, { $set: { themeMode: "light" } })
      assert.equal((await get()).status, 401)
      assert.equal((await save({ theme: "dark" })).status, 401)
      assert.equal((await save({ theme: "dark" }, outsider)).status, 409)
      assert.equal((await save({ textSize: "bogus" }, author)).status, 400)
      assert.equal((await save({ autoCollapseSidebar: "false" }, author)).status, 400)
      assert.equal((await save({ defaultDesktopEditorView: "view" }, author)).status, 400)
      assert.equal((await save({ defaultEditorView: "view" }, author)).status, 400)
      assert.deepEqual((await get(author)).body, {
        userId,
        snapshot: { revision: 0, preferences: { ...defaultPersonalAppearance, theme: "light" } },
      })

      const writes = await Promise.all([
        save({
          theme: "inherit",
          textSize: "large",
          autoCollapseSidebar: false,
          defaultDesktopEditorView: "preview",
          defaultMobileEditorView: "editor",
        }, author),
        save({
          mobileNavigation: "left",
          editorLineNumbers: false,
          editorTheme: "sepia",
          editorFontSize: "extra-large",
          editorLineWrap: false,
          editorHighlightActiveLine: false,
          editorSpellcheck: true,
        }, author),
      ])
      assert.deepEqual(writes.map(({ status }) => status), [200, 200])
      assert.deepEqual(writes.map(({ body }) => body.snapshot.revision).sort(), [1, 2])
      const expected = {
        ...defaultPersonalAppearance,
        textSize: "large",
        autoCollapseSidebar: false,
        defaultDesktopEditorView: "preview",
        defaultMobileEditorView: "editor",
        mobileNavigation: "left",
        editorLineNumbers: false,
        editorTheme: "sepia",
        editorFontSize: "extra-large",
        editorLineWrap: false,
        editorHighlightActiveLine: false,
        editorSpellcheck: true,
      }
      assert.deepEqual((await get(author)).body, {
        userId,
        snapshot: { revision: 2, preferences: expected },
      })
      assert.equal(
        (await db.collection<UserDoc>("users").findOne({ _id: author._id }))?.appearance
          ?.defaultDesktopEditorView,
        "preview",
      )
      assert.equal(
        (await db.collection<UserDoc>("users").findOne({ _id: author._id }))?.appearance
          ?.defaultMobileEditorView,
        "editor",
      )
      assert.deepEqual((await get(outsider)).body.snapshot.preferences, defaultPersonalAppearance)

      const slug = "editor-preferences-share"
      const sharedNote = page(slug, null, {
        shareSlug: slug, shareView: "edit", readPermission: "link", writePermission: "link",
      })
      await notes.insertOne(sharedNote)
      const openShared = (person?: UserDoc) =>
        requestScope(request(`/s/${slug}`, person), () => getSharedNote(slug))
      assert.deepEqual((await openShared(author))?.editorPreferences, expected)
      assert.deepEqual((await openShared(outsider))?.editorPreferences, defaultPersonalAppearance)
      assert.equal((await openShared())?.editorPreferences, undefined)
      await notes.deleteOne({ _id: sharedNote._id })
    })

    await t.test("visual editor Markdown saves respect the share view and revision", async () => {
      const slug = "visual-editor-test"
      const note = page(slug, null, {
        publication: null, shareSlug: slug, shareView: "edit", readPermission: "link", writePermission: "link",
      })
      await notes.insertOne(note)
      const noteId = note._id.toString()
      const context = { params: Promise.resolve({ noteId }) }
      const save = async (content: string, revision: number, person?: UserDoc, share = slug) => {
        const req = request(`/api/notes/${noteId}`, person, {
          method: "PATCH",
          headers: { "content-type": "application/json", "x-backtick-share": share },
          body: JSON.stringify({ content, revision }),
        })
        return requestScope(req, () => PATCH(req, context))
      }

      const content = "---\nlayout: note\n---\n# Visual edit\n\n- [x] A task\n\n**Bold**"
      assert.equal((await save(content, note.revision)).status, 401)
      assert.equal((await save(content, note.revision, outsider, "old-share")).status, 403)
      const saved = await save(content, note.revision, outsider)
      assert.equal(saved.status, 200)
      const { revision } = await saved.json()
      assert.equal(revision, note.revision + 1)
      assert.equal((await save("Stale edit", note.revision, outsider)).status, 409)

      await notes.updateOne({ _id: note._id }, { $set: { shareView: "view" } })
      assert.equal((await save("View-only edit", revision, outsider)).status, 403)
      assert.equal((await notes.findOne({ _id: note._id }))?.content, content)
    })

    await t.test("address probes use PATCH rules and require note management", async () => {
      const root = folder("address-root", { siteSlug: "address-site", publishedAt: now })
      const child = folder("address-child", { parentId: root._id })
      const target = page("address-own", root._id, { shareSlug: "self-address" })
      const standalone = page("address-standalone", null, { shareSlug: "occupied-address", deletedAt: now })
      await folders.insertMany([root, child])
      await notes.insertMany([target, standalone, page("address-sibling", root._id), page("address-sibling", child._id)])
      const probe = async (addressType: string, slug: string, person?: UserDoc, noteId = target._id.toString()) => {
        const query = new URLSearchParams({ addressType, slug })
        const req = request(`/api/notes/${noteId}?${query}`, person)
        const res = await requestScope(req, () => GET(req, { params: Promise.resolve({ noteId }) }))
        assert.match(res.headers.get("cache-control") ?? "", /\bno-store\b/)
        return { status: res.status, body: await res.json() }
      }
      assert.equal((await probe("share", "occupied-address")).status, 401)
      const denied = await probe("share", "occupied-address", member)
      assert.equal(denied.status, 404)
      assert.deepEqual(denied, await probe("share", "occupied-address", outsider, new ObjectId().toString()))
      assert.equal((await probe("share", "-invalid", author)).status, 400)
      assert.equal((await probe("unknown", "valid", author)).status, 400)
      assert.deepEqual(await probe("share", " SELF-ADDRESS ", author), { status: 200, body: { available: true } })
      assert.deepEqual(await probe("share", "occupied-address", manager), { status: 200, body: { available: false } })
      assert.deepEqual(await probe("publication", "address-own", author), { status: 200, body: { available: true } })
      assert.deepEqual(await probe("publication", "address-child", author), { status: 200, body: { available: false } })
      assert.deepEqual(await probe("publication", "address-sibling", author), { status: 200, body: { available: false } })
      assert.deepEqual(await probe("publication", "address-site", author), { status: 200, body: { available: true } })
      const outside = page("address-outside", null)
      await notes.insertMany([outside, page("address-reserved", null)])
      assert.deepEqual(await probe("publication", "address-site", author, outside._id.toString()), { status: 200, body: { available: false } })
      assert.deepEqual(await probe("publication", "address-reserved", author, outside._id.toString()), { status: 200, body: { available: false } })
      assert.deepEqual(await probe("publication", "address-sibling", author, outside._id.toString()), { status: 200, body: { available: true } })
    })

    await t.test("folder site settings persist independently of note publication and address checks enforce management", async () => {
      const root = folder("workspace-folder")
      const child = folder("site-section", { parentId: root._id })
      const live = page("live-guide", child._id)
      const draft = page("private-draft", child._id, { publication: null, shareSlug: "not-a-publication" })
      await folders.insertMany([root, child])
      await notes.insertMany([live, draft, page("folder-site-taken", null)])
      const folderId = root._id.toString()
      const probe = async (slug: string, person?: UserDoc) => {
        const req = request(`/api/workspaces/${workspace}/folders/${folderId}/address?${new URLSearchParams({ slug })}`, person)
        const res = await requestScope(req, () => checkSiteAddress(req, { params: Promise.resolve({ workspace, folderId }) }))
        assert.match(res.headers.get("cache-control") ?? "", /\bno-store\b/)
        return { status: res.status, body: await res.json() }
      }
      assert.equal((await probe("folder-site-taken")).status, 404)
      assert.equal((await probe("folder-site-taken", member)).status, 404)
      assert.deepEqual(await probe("folder-site-taken", manager), { status: 200, body: { available: false } })
      assert.deepEqual(await probe("folder-site-live", manager), { status: 200, body: { available: true } })
      const managerRequest = request(`/w/${workspace}`, manager)
      const settings = { title: "  Reader handbook  ", description: "  Find the latest guides.  ", indexable: false }
      const save = (index: string | null, slug = "folder-site-live") =>
        requestScope(managerRequest, () => publishFolderFor(workspace, folderId, slug, index, settings))
      assert.equal((await save(null, "folder-site-taken")).ok, false)
      assert.equal((await save(draft._id.toString())).ok, false)
      assert.equal((await save(null)).ok, true)
      assert.deepEqual(await probe("folder-site-live", manager), { status: 200, body: { available: true } })
      const stored = await folders.findOne({ _id: root._id })
      assert.equal(stored?.name, "workspace-folder")
      assert.equal(stored?.siteTitle, "Reader handbook")
      assert.equal(stored?.siteDescription, "Find the latest guides.")
      const home = Promise.resolve({ site: "folder-site-live" })
      const metadata = await generateMetadata({ params: home })
      assert.equal(metadata.title, "Reader handbook")
      assert.equal(metadata.description, "Find the latest guides.")
      assert.match(renderToStaticMarkup(await publicPageAsGuest({ params: home })), /Find the latest guides\./)
      assert.deepEqual(metadata.robots, { index: false, follow: true })
      assert.deepEqual((await generateMetadata({
        params: Promise.resolve({ site: "folder-site-live", path: ["site-section", "live-guide"] }),
      })).robots, { index: false, follow: true })
      assert.equal(await route("folder-site-live/site-section/private-draft"), null)
      assert.equal((await notes.findOne({ _id: draft._id }))?.publication, null)
      assert.equal((await save(live._id.toString())).ok, true)
      const index = await route("folder-site-live")
      assert.equal(index?.kind === "folder" ? index.indexNote?.id : null, live._id.toString())
      assert.equal((await requestScope(managerRequest, () => unpublishFolderFor(workspace, folderId))).ok, true)
      assert.equal(await route("folder-site-live"), null)
      assert.equal((await notes.findOne({ _id: live._id }))?.publication?.status, "published")
      assert.equal((await requestScope(managerRequest, () => publishFolderFor(workspace, folderId, "folder-site-live", live._id.toString()))).ok, true)
      assert.equal((await generateMetadata({ params: home })).title, "Reader handbook")
    })

    await t.test("a site inside a workspace folder shows published notes and empty subfolders together", async () => {
      const workspaceParent = folder("workspace-parent")
      const root = folder("docs-root", { parentId: workspaceParent._id, siteSlug: "folder-navigation", publishedAt: now })
      const section = folder("field-notes", { name: "Field Notes", parentId: root._id })
      const subsection = folder("reference", { name: "Reference", parentId: section._id })
      const deleted = folder("private-folder", { parentId: section._id, deletedAt: now })
      const offline = folder("offline-folder", { parentId: section._id, siteSlug: "offline-reference", siteOffline: true })
      const intro = page("overview-note", root._id)
      const parentPage = page("field-guide", section._id)
      const draft = page("unpublished-secret", subsection._id, { publication: null })
      await folders.insertMany([workspaceParent, root, section, subsection, deleted, offline])
      await notes.insertMany([intro, parentPage, draft])

      const render = async (path?: string[]) => renderToStaticMarkup(await publicPageAsGuest({
        params: Promise.resolve({ site: "folder-navigation", path }),
      }))
      const home = await render()
      assert.match(home, /href="\/p\/folder-navigation\/field-notes"/)
      assert.match(home, /href="\/p\/folder-navigation\/overview-note"/)
      assert.match(home, /href="\/p\/folder-navigation\/field-notes\/field-guide"/)
      assert.match(home, /Browse this folder/)
      assert.match(home, /2 published pages/)
      assert.doesNotMatch(home, /workspace-parent|unpublished-secret/)
      assert.equal((await route("folder-navigation/overview-note"))?.kind, "note")
      const parent = await render(["field-notes"])
      assert.match(parent, /href="\/p\/folder-navigation\/field-notes\/reference"/)
      assert.match(parent, /href="\/p\/folder-navigation\/field-notes\/field-guide"/)
      assert.doesNotMatch(parent, /private-folder|offline-folder/)
      const child = await render(["field-notes", "reference"])
      assert.match(child, /<h1[^>]*>Reference<\/h1>/)
      assert.match(child, /There are no published pages here yet/)
      assert.doesNotMatch(child, /unpublished-secret/)
      assert.equal(await route("folder-navigation/field-notes/reference/unpublished-secret"), null)
      assert.equal(await route("folder-navigation/field-notes/private-folder"), null)
      assert.equal(await route("folder-navigation/field-notes/offline-folder"), null)

      await notes.updateOne({ _id: draft._id }, { $set: { title: "Published reference", publication: published("reference-note") } })
      assert.match(await render(["field-notes", "reference"]), /href="\/p\/folder-navigation\/field-notes\/reference\/reference-note"/)
      assert.equal((await route("folder-navigation/field-notes/reference/reference-note"))?.kind, "note")
    })

    await t.test("granular publication preferences persist without changing the workspace title", async () => {
      const index = page("preferences-index", null, {
        publication: published("preferences-index", { title: "Reader home", showAuthor: false }),
      })
      const site = folder("preferences", { siteSlug: "preferences-site", publishedAt: now, siteIndexNoteId: index._id })
      index.folderId = site._id
      const target = page("workspace-title", site._id)
      await folders.insertOne(site)
      await notes.insertMany([index, target])
      const noteId = target._id.toString()
      const publication = {
        status: "published",
        slug: "workspace-title",
        description: "",
        topics: ["test-topic"],
        coverPath: null,
        commentsEnabled: false,
      }
      const patch = async (revision: number, patch: unknown) => {
        const req = request(`/api/notes/${noteId}`, author, {
          method: "PATCH",
          body: JSON.stringify({ revision, publication: patch }),
        })
        const res = await requestScope(req, () => PATCH(req, { params: Promise.resolve({ noteId }) }))
        return { status: res.status, body: await res.json() }
      }
      const preferences = ({
        publicationTitle,
        publicationIndexable,
        publicationShowAuthor,
        publicationShowTopics,
        publicationCommentAudience,
      }: Record<string, unknown>) => [
        publicationTitle, publicationIndexable, publicationShowAuthor, publicationShowTopics, publicationCommentAudience,
      ]
      const defaults = await patch(1, publication)
      assert.equal(defaults.status, 200)
      assert.deepEqual(preferences(defaults.body), ["", true, true, true, "signed-in"])
      assert.equal((await patch(2, { ...publication, indexable: "false" })).status, 400)
      const changed = await patch(2, {
        ...publication, title: "  Reader title  ", indexable: false, showAuthor: false, showTopics: false, commentAudience: "managers",
      })
      assert.equal(changed.status, 200)
      assert.equal(changed.body.title, "workspace-title")
      assert.deepEqual(preferences(changed.body), ["Reader title", false, false, false, "managers"])
      const oldClient = await patch(3, publication)
      assert.equal(oldClient.status, 200)
      assert.deepEqual(preferences(oldClient.body), preferences(changed.body))

      const params = Promise.resolve({ site: "preferences-site", path: ["workspace-title"] })
      const metadata = await generateMetadata({ params })
      assert.equal(metadata.title, "Reader title")
      assert.deepEqual(metadata.robots, { index: false, follow: true })
      assert.equal(metadata.openGraph?.title, "Reader title")
      assert.equal(metadata.twitter?.title, "Reader title")
      assert.equal(metadata.openGraph && "authors" in metadata.openGraph ? metadata.openGraph.authors : undefined, undefined)
      assert.equal(metadata.openGraph && "tags" in metadata.openGraph ? metadata.openGraph.tags : undefined, undefined)
      const markup = renderToStaticMarkup(await publicPageAsGuest({ params }))
      assert.match(markup, /<h1[^>]*>Reader title<\/h1>/)
      assert.match(markup, /<span>Reader title<\/span>/)
      assert.match(markup, /Reader home/)
      assert.doesNotMatch(markup, /By author|aria-label="Topics"|test-topic/)
      const homeParams = Promise.resolve({ site: "preferences-site" })
      const home = await generateMetadata({ params: homeParams })
      assert.equal(home.title, "Reader home")
      assert.deepEqual(home.robots, { index: true, follow: true })
      assert.equal(home.openGraph && "authors" in home.openGraph ? home.openGraph.authors : undefined, undefined)
      assert.match(renderToStaticMarkup(await publicPageAsGuest({ params: homeParams })), /<h1[^>]*>Reader home<\/h1>/)

      const fallback = await patch(4, { ...publication, title: " ", showAuthor: true, showTopics: true })
      assert.deepEqual(preferences(fallback.body), ["", false, true, true, "managers"])
      const visibleMetadata = await generateMetadata({ params })
      assert.equal(visibleMetadata.title, "workspace-title")
      assert.deepEqual(visibleMetadata.openGraph && "authors" in visibleMetadata.openGraph ? visibleMetadata.openGraph.authors : undefined, ["author"])
      assert.deepEqual(visibleMetadata.openGraph && "tags" in visibleMetadata.openGraph ? visibleMetadata.openGraph.tags : undefined, ["test-topic"])
    })

    await t.test("competing address writes cannot both enter the critical section", async () => {
      let markEntered!: () => void
      let release!: () => void
      const entered = new Promise<void>((resolve) => { markEntered = resolve })
      const finish = new Promise<void>((resolve) => { release = resolve })
      const first = withPublicAddressLock(async () => {
        markEntered()
        await finish
        return "first"
      })
      await Promise.race([entered, first])
      try {
        assert.equal(await withPublicAddressLock(async () => "second"), null)
      } finally {
        release()
        await first
      }
      assert.equal(await withPublicAddressLock(async () => "retry"), "retry")
    })

    await t.test(
      "public routing hides ineligible pages and resolves only current canonicals",
      async () => {
        const root = folder("root", { siteSlug: "guide", publishedAt: now })
        const chapter = folder("chapter", { parentId: root._id })
        const legacy = folder("legacy", {
          parentId: root._id,
          siteSlug: "never-published",
        })
        const nested = folder("inner", {
          parentId: root._id,
          siteSlug: "nested",
          publishedAt: now,
        })
        const offline = folder("offline", {
          parentId: root._id,
          siteSlug: "reserved",
          siteOffline: true,
        })
        const deleted = folder("removed", {
          parentId: root._id,
          deletedAt: now,
        })
        const hiddenSite = folder("hidden", {
          parentId: deleted._id,
          siteSlug: "hidden",
          publishedAt: now,
        })
        const index = page("start", chapter._id)
        const chapterPage = page("chapter-page", chapter._id)
        const nestedPage = page("nested-page", nested._id)
        const legacyPage = page("legacy-page", legacy._id)
        root.siteIndexNoteId = index._id
        await folders.insertMany([
          root,
          chapter,
          legacy,
          nested,
          offline,
          deleted,
          hiddenSite,
        ])
        await notes.insertMany([
          index,
          chapterPage,
          nestedPage,
          legacyPage,
          page("offline-page", offline._id),
          page("removed-page", deleted._id),
          page("orphaned", new ObjectId()),
          page("removed-note", root._id, { deletedAt: now }),
          page("draft", root._id, {
            publication: published("draft", { status: "draft" }),
          }),
          // Older records can collide; a folder wins over a page, and duplicate
          // standalone notes do not resolve to an arbitrary document.
          page("chapter", root._id),
          page("collision", null),
          page("collision", null),
          page("standalone", null),
        ])

        const site = await route("guide")
        assert.equal(site?.kind, "folder")
        assert.equal(site.canonicalPath, "/p/guide")
        assert.equal(site.indexNote?.id, index._id.toHexString())
        assert.deepEqual(
          site.pages.map((item) => item.id).sort(),
          [
            index._id.toHexString(),
            chapterPage._id.toHexString(),
            legacyPage._id.toHexString(),
          ].sort(),
        )
        assert.equal(
          (await route("guide/chapter/start"))?.canonicalPath,
          "/p/guide",
        )
        assert.equal((await route("guide/chapter"))?.kind, "folder")
        assert.equal(
          (await route("guide/chapter/chapter-page"))?.canonicalPath,
          "/p/guide/chapter/chapter-page",
        )
        assert.equal(
          (await route("guide/inner/nested-page"))?.canonicalPath,
          "/p/nested/nested-page",
        )
        assert.equal((await route("standalone"))?.kind, "note")
        for (const address of [
          "collision",
          "guide/draft",
          "guide/removed-note",
          "removed-page",
          "orphaned",
          "hidden",
          "offline-page",
          "reserved",
          "guide/offline/offline-page",
        ]) {
          assert.equal(await route(address), null, address)
        }

        await folders.updateOne(
          { _id: root._id },
          { $set: { siteSlug: "renamed-guide" } },
        )
        await folders.updateOne(
          { _id: chapter._id },
          { $set: { slug: "section" } },
        )
        await notes.updateOne(
          { _id: chapterPage._id },
          { $set: { "publication.slug": "renewed" }, $inc: { revision: 1 } },
        )
        assert.equal(await route("guide"), null)
        assert.equal(await route("renamed-guide/chapter/chapter-page"), null)
        assert.equal(await route("renamed-guide/section/chapter-page"), null)
        assert.equal(await route("renewed"), null)
        assert.equal(
          (await route("renamed-guide/section/renewed"))?.canonicalPath,
          "/p/renamed-guide/section/renewed",
        )

        await folders.updateOne(
          { _id: root._id },
          { $set: { publishedAt: null, siteOffline: true } },
        )
        assert.equal(await route("renamed-guide"), null)
        assert.equal(await route("renamed-guide/section/renewed"), null)
        assert.equal(await route("renewed"), null)
        assert.equal((await route("nested/nested-page"))?.kind, "note")
      },
    )

    await t.test(
      "asset access needs the correct note association and active reader context",
      async () => {
        const site = folder("asset-library", {
          siteSlug: "assets",
          publishedAt: now,
        })
        const note = page("index", site._id, {
          shareSlug: "old-share",
          readPermission: "link",
        })
        const attached = upload(note._id)
        const associated = upload(null, outsider._id)
        const legacyOwnerUpload = upload(null)
        const cover = upload(note._id)
        const stale = upload(note._id)
        const unrelated = upload(new ObjectId())
        note.publication = published("index", { coverPath: uploadPath(cover) })
        note.attachmentIds = [associated._id]
        note.content =
          [attached, associated, legacyOwnerUpload, unrelated]
            .map((file) => `![image](${uploadPath(file)})`)
            .join("\n\n") +
          `\n\n\`\`\`md\n![not rendered](${uploadPath(stale)})\n\`\`\``
        site.siteIndexNoteId = note._id
        await folders.insertOne(site)
        await notes.insertOne(note)
        await db
          .collection<UploadDoc>("uploads")
          .insertMany([
            attached,
            associated,
            legacyOwnerUpload,
            cover,
            stale,
            unrelated,
          ])

        const share = new URLSearchParams({ share: "old-share" })
        const publication = new URLSearchParams({ publication: "/p/assets" })
        for (const file of [attached, associated, legacyOwnerUpload]) {
          assert.equal(await canReadUpload(file, share, null), true)
          assert.equal(await canReadUpload(file, publication, null), true)
        }
        for (const file of [stale, unrelated]) {
          assert.equal(await canReadUpload(file, share, null), false)
          assert.equal(await canReadUpload(file, publication, null), false)
        }
        assert.equal(await canReadUpload(cover, share, null), false)
        assert.equal(await canReadUpload(cover, publication, null), true)
        assert.equal(
          await canReadUpload(
            attached,
            new URLSearchParams({ publication: "/p/assets/index" }),
            null,
          ),
          false,
        )
        assert.equal(
          await canReadUpload(
            attached,
            new URLSearchParams({
              share: "old-share",
              publication: "/p/assets",
            }),
            null,
          ),
          false,
        )
        const editor = new URLSearchParams({ note: note._id.toHexString() })
        assert.equal(await canReadUpload(associated, editor, member), true)
        assert.equal(await canReadUpload(attached, editor, outsider), false)
        assert.equal(
          await canReadUpload(attached, new URLSearchParams(), null),
          false,
        )

        await notes.updateOne(
          { _id: note._id },
          { $set: { shareSlug: "new-share" } },
        )
        assert.equal(await canReadUpload(attached, share, null), false)
        const currentShare = new URLSearchParams({ share: "new-share" })
        assert.equal(await canReadUpload(attached, currentShare, null), true)
        await notes.updateOne(
          { _id: note._id },
          { $set: { readPermission: "owner" } },
        )
        assert.equal(await canReadUpload(attached, currentShare, null), false)
        assert.equal(await canReadUpload(attached, publication, null), true)
        await folders.updateOne(
          { _id: site._id },
          { $set: { publishedAt: null, siteOffline: true } },
        )
        assert.equal(await canReadUpload(attached, publication, null), false)
      },
    )

    await t.test("S3 images retain note, identity, and admin permissions", async (t) => {
      const directory = await mkdtemp(join(tmpdir(), "backtick-integration-images-"))
      const envNames = ["APP_URL", "UPLOAD_DIR", "S3_SETTINGS_KEY", "S3_TRUSTED_ENDPOINT",
        "S3_ENABLED", "S3_BUCKET", "S3_REGION", "S3_ENDPOINT", "S3_FORCE_PATH_STYLE",
        "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_SESSION_TOKEN"]
      const original = new Map(envNames.map((name) => [name, process.env[name]]))
      for (const name of envNames) delete process.env[name]
      const origin = "https://backtick.example.test"
      process.env.APP_URL = origin
      process.env.UPLOAD_DIR = directory
      process.env.S3_SETTINGS_KEY = "isolated-integration-test-key"
      t.after(async () => {
        for (const [name, value] of original) {
          if (value === undefined) delete process.env[name]
          else process.env[name] = value
        }
        await rm(directory, { recursive: true, force: true })
      })

      const note = page("uploaded-images", null, {
        createdBy: manager._id, shareSlug: "uploaded-images", shareView: "edit",
        readPermission: "link", writePermission: "link", publication: null,
      })
      await notes.insertOne(note)
      const noteId = note._id.toHexString()
      const uploads = db.collection<UploadDoc>("uploads")
      const uploadTo = async (viewer: UserDoc, fields: Record<string, string>, size?: number) => {
        const req = request("/api/uploads", viewer, { method: "POST", body: imageForm(fields, size) })
        return requestScope(req, () => postImage(req))
      }
      const download = async (url: string, query = "", viewer?: UserDoc) => {
        const req = request(`${url}${query}`, viewer)
        const id = url.split("/").at(-1)!
        return requestScope(req, () => getImage(req, { params: Promise.resolve({ id }) }))
      }
      const update = (kind: "account" | "workspace", target: ObjectId, viewer: UserDoc, body = imageForm()) => {
        const ownerId = target.toHexString()
        const req = request(identityImagePath(kind, ownerId), viewer, { method: "PATCH", body })
        return requestScope(req, () => patchIdentityImage(req, { params: Promise.resolve({ kind, ownerId }) }))
      }
      const identity = (url: string, viewer?: UserDoc) => {
        const [, , , kind, ownerId, imageId] = url.split("/")
        const req = request(url, viewer)
        return requestScope(req, () => getIdentityImage(req, { params: Promise.resolve({ kind, ownerId, imageId }) }))
      }
      const configure = (viewer: UserDoc, operation: Parameters<typeof changeInstanceStorage>[0], body = new FormData()) => {
        const req = request("/admin/storage", viewer)
        return requestScope(req, () => changeInstanceStorage(operation, body))
      }
      const revisionForm = async (body = new FormData()) => {
        const saved = await readInstanceStorage()
        if (saved) body.set("revision", saved.revision)
        return body
      }
      const setLimit = (viewer: UserDoc, value: unknown) => {
        const req = request("/admin/storage", viewer)
        return requestScope(req, () => saveImageUploadLimit(value))
      }

      assert.equal(await readImageUploadLimit(), 5)
      assert.equal((await setLimit(manager, 2)).ok, false)
      assert.equal((await setLimit(instanceAdmin, 51)).ok, false)
      assert.equal((await setLimit(instanceAdmin, 1.5)).ok, false)
      assert.equal((await uploadTo(manager, { noteId }, 6 * bytesPerMb)).status, 413)
      process.env.S3_ENABLED = "false"
      assert.deepEqual(await setLimit(instanceAdmin, 7), { ok: true })
      assert.equal(await readImageUploadLimit(), 7)
      const bigger = await uploadTo(manager, { noteId }, 6 * bytesPerMb)
      assert.equal(bigger.status, 200)
      const biggerPath = (await bigger.json()).url as string
      assert.equal((await (await download(biggerPath, "", manager)).arrayBuffer()).byteLength, 6 * bytesPerMb)
      delete process.env.S3_ENABLED
      assert.deepEqual(await setLimit(instanceAdmin, 1), { ok: true })
      assert.equal((await update("account", manager._id, manager, imageForm({}, bytesPerMb + 1))).status, 413)
      assert.deepEqual(await setLimit(instanceAdmin, 5), { ok: true })

      const legacy = await uploadTo(manager, { noteId })
      assert.equal(legacy.status, 200)
      const legacyUrl = (await legacy.json()).url as string
      assert.equal((await download(legacyUrl)).status, 404)
      assert.deepEqual(Buffer.from(await (await download(legacyUrl, "", manager)).arrayBuffer()), png)
      assert.equal((await update("account", manager._id, member)).status, 403)
      assert.equal((await update("workspace", workspaceId, member)).status, 403)
      assert.equal((await update("workspace", workspaceId, instanceAdmin)).status, 403)
      assert.equal((await update("account", manager._id, manager)).status, 409)
      assert.equal((await configure(manager, "save")).ok, false)

      await t.test("removal archives the destination without leaving an active connection", async () => {
        const connection = {
          bucket: "archive-fixture",
          region: "auto",
          endpoint: "https://objects.example.test",
          pathStyle: true,
          encryptedCredentials: encryptS3Credentials({
            accessKeyId: "fixture-access",
            secretAccessKey: "fixture-secret",
          }),
        }
        const first = { ...connection, enabled: true, revision: randomUUID() }
        const location = s3LocationId(connection)
        try {
          assert.equal(await writeInstanceStorage(first), true)
          const firstForm = await revisionForm()
          assert.equal((await configure(manager, "remove", firstForm)).ok, false)
          process.env.S3_ENABLED = "false"
          try {
            assert.equal((await configure(instanceAdmin, "remove", firstForm)).ok, false)
          } finally {
            delete process.env.S3_ENABLED
          }
          assert.deepEqual(await configure(instanceAdmin, "disable", firstForm), { ok: true })
          assert.equal(await selectImageWriteConfig(), null)
          assert.equal((await configure(instanceAdmin, "remove", firstForm)).ok, false)
          assert.deepEqual(await configure(instanceAdmin, "remove", await revisionForm()), { ok: true })
          assert.equal(await readInstanceStorage(), undefined)
          assert.equal(await selectImageWriteConfig(), null)
          assert.deepEqual(await readInstanceStorageForDestination(location), connection)
          const replacement = { ...first, bucket: "replacement-fixture", revision: randomUUID() }
          assert.equal(await writeInstanceStorage(replacement), true)
          assert.equal((await selectImageWriteConfig())?.bucket, replacement.bucket)
          assert.deepEqual(await readInstanceStorageForDestination(location), connection)
        } finally {
          await db.collection<{ _id: "instance" }>("settings").updateOne(
            { _id: "instance" },
            { $unset: { storage: "", storageArchive: "" } },
          )
        }
      })

      const bucket = process.env.BACKTICK_TEST_S3_BUCKET
      if (!bucket) {
        t.diagnostic("Set BACKTICK_TEST_S3_BUCKET to also exercise a live S3-compatible service.")
        return
      }
      const form = new FormData()
      const endpoint = process.env.BACKTICK_TEST_S3_ENDPOINT ?? ""
      if (endpoint) process.env.S3_TRUSTED_ENDPOINT = endpoint
      for (const [name, value] of Object.entries({
        bucket, endpoint, region: process.env.BACKTICK_TEST_S3_REGION ?? "us-east-1",
        accessKeyId: process.env.BACKTICK_TEST_S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.BACKTICK_TEST_S3_SECRET_ACCESS_KEY ?? "",
        sessionToken: process.env.BACKTICK_TEST_S3_SESSION_TOKEN ?? "",
      })) form.set(name, value)
      if (process.env.BACKTICK_TEST_S3_PATH_STYLE === "true") form.set("pathStyle", "on")
      assert.deepEqual(await configure(instanceAdmin, "test", form), { ok: true })
      assert.equal(await readInstanceStorage(), undefined)
      assert.deepEqual(await configure(instanceAdmin, "save", form), { ok: true })
      const persisted = await readInstanceStorage()
      assert.equal(persisted?.enabled, true)
      assert.ok(persisted?.encryptedCredentials)
      assert.deepEqual(await configure(instanceAdmin, "test-saved", await revisionForm()), { ok: true })
      assert.deepEqual(await readInstanceStorage(), persisted)
      assert.equal((await selectImageWriteConfig())?.bucket, bucket)
      assert.deepEqual(Buffer.from(await (await download(legacyUrl, "", manager)).arrayBuffer()), png)

      const trackedUrls: string[] = []
      try {
        const publishCover = async (coverPath: string, revision: number) => {
          const req = request(`/api/notes/${noteId}`, manager, { method: "PATCH", body: JSON.stringify({
            revision, publication: { status: "published", slug: "s3-cover", coverPath, description: "", topics: [], commentsEnabled: false },
          }) })
          return requestScope(req, () => PATCH(req, { params: Promise.resolve({ noteId }) }))
        }
        const missingCover = upload(note._id)
        await uploads.insertOne(missingCover)
        assert.equal((await publishCover(uploadPath(missingCover), 1)).status, 503)
        assert.equal((await notes.findOne({ _id: note._id }))?.publication, null)

        trackedUrls.push(legacyUrl)
        const publishedWithLegacy = await publishCover(legacyUrl, 1)
        assert.equal(publishedWithLegacy.status, 200, await publishedWithLegacy.text())
        const legacyId = new ObjectId(legacyUrl.split("/").at(-1)!)
        assert.equal((await uploads.findOne({ _id: legacyId }))?.location?.backend, "s3")
        const coverQuery = "?publication=%2Fp%2Fs3-cover"
        assert.deepEqual(Buffer.from(await (await download(legacyUrl, coverQuery)).arrayBuffer()), png)
        assert.equal((await download(legacyUrl)).status, 404)

        const replacementCover = await uploadTo(manager, { noteId })
        assert.equal(replacementCover.status, 200)
        const replacementCoverPath = (await replacementCover.json()).url as string
        trackedUrls.push(replacementCoverPath)
        const replacementId = new ObjectId(replacementCoverPath.split("/").at(-1)!)
        assert.equal((await uploads.findOne({ _id: replacementId }))?.location?.backend, "s3")
        const publishedWithReplacement = await publishCover(replacementCoverPath, 2)
        assert.equal(publishedWithReplacement.status, 200, await publishedWithReplacement.text())
        assert.deepEqual(Buffer.from(await (await download(replacementCoverPath, coverQuery)).arrayBuffer()), png)
        assert.equal((await download(legacyUrl, coverQuery)).status, 404)

        const badLink = await uploadTo(outsider, { noteId, shareSlug: "revoked" })
        assert.equal(badLink.status, 403)
        const s3Upload = await uploadTo(outsider, { noteId, shareSlug: "uploaded-images" })
        assert.equal(s3Upload.status, 200)
        const uploadUrl = (await s3Upload.json()).url as string
        trackedUrls.push(uploadUrl)
        assert.equal((await download(uploadUrl, "?share=uploaded-images")).status, 404)
        assert.equal((await download(uploadUrl, "?share=uploaded-images", outsider)).status, 200)
        await notes.updateOne({ _id: note._id }, { $set: { content: `![s3](${origin}${uploadUrl})` } })
        const shared = await download(uploadUrl, "?share=uploaded-images")
        assert.equal(shared.status, 200)
        assert.match(shared.headers.get("cache-control") ?? "", /private, no-store/)
        assert.deepEqual(Buffer.from(await shared.arrayBuffer()), png)
        await notes.updateOne({ _id: note._id }, { $set: { shareSlug: "new-uploaded-images" } })
        assert.equal((await download(uploadUrl, "?share=uploaded-images")).status, 404)

        const draftNoteId = new ObjectId().toHexString()
        const draftPath = `/api/notes/${draftNoteId}`
        const pending = await uploadTo(manager, { draftNoteId })
        assert.equal(pending.status, 200)
        const draftUpload = (await pending.json()).url as string
        trackedUrls.push(draftUpload)
        const create = request(draftPath, manager, { method: "POST",
          body: JSON.stringify({ workspace, content: "Typed while uploading", tags: [] }) })
        const quickContext = { params: Promise.resolve({ noteId: draftNoteId }) }
        assert.equal((await requestScope(create, () => createQuickNote(create, quickContext))).status, 201)
        const patch = request(draftPath, manager, { method: "PATCH",
          body: JSON.stringify({ revision: 1, content: `![drop](${origin}${draftUpload})`,
            share: { slug: "s3-quick-note", view: "view", read: "link", write: "owner", commentsEnabled: false } }) })
        const saved = await requestScope(patch, () => PATCH(patch, quickContext))
        assert.equal(saved.status, 200, await saved.text())
        assert.equal((await download(draftUpload, "?share=s3-quick-note")).status, 200)
        assert.equal((await download(draftUpload, `?note=${noteId}`, manager)).status, 404)

        const logo = await update("workspace", workspaceId, manager)
        assert.equal(logo.status, 200)
        const logoUrl = (await logo.json()).url as string
        const avatar = await update("account", manager._id, manager)
        assert.equal(avatar.status, 200)
        let avatarUrl = (await avatar.json()).url as string
        assert.equal((await identity(logoUrl, member)).status, 200)
        assert.equal((await identity(logoUrl, outsider)).status, 404)
        assert.equal((await identity(avatarUrl, member)).status, 200)
        assert.equal((await identity(avatarUrl, outsider)).status, 404)
        assert.equal((await identity(avatarUrl)).status, 404)

        process.env.S3_BUCKET = `different-backtick-${randomUUID()}`
        assert.equal((await selectImageWriteConfig())?.bucket, process.env.S3_BUCKET)
        assert.equal((await identity(avatarUrl, manager)).status, 200)
        assert.equal((await configure(instanceAdmin, "disable")).ok, false)
        const override: Record<string, string> = {
          S3_BUCKET: bucket,
          S3_ENDPOINT: endpoint,
          S3_REGION: String(form.get("region")),
          S3_FORCE_PATH_STYLE: String(form.get("pathStyle") === "on"),
          S3_ACCESS_KEY_ID: String(form.get("accessKeyId")),
          S3_SECRET_ACCESS_KEY: `invalid-credentials-${randomUUID()}`,
          S3_SESSION_TOKEN: String(form.get("sessionToken")),
        }
        try {
          Object.assign(process.env, override)
          assert.equal((await update("account", manager._id, manager)).status, 503)
        } finally {
          for (const name of Object.keys(override)) delete process.env[name]
        }
        assert.equal((await identity(avatarUrl, manager)).status, 200)
        const replacement = await update("account", manager._id, manager)
        assert.equal(replacement.status, 200)
        assert.equal((await identity(avatarUrl, manager)).status, 404)
        avatarUrl = (await replacement.json()).url as string
        assert.equal((await identity(avatarUrl, manager)).status, 200)
        assert.deepEqual(await configure(instanceAdmin, "disable", await revisionForm()), { ok: true })
        assert.equal(await selectImageWriteConfig(), null)
        assert.equal((await update("workspace", workspaceId, manager)).status, 409)
        assert.equal((await identity(logoUrl, manager)).status, 200)

        const edit = await revisionForm()
        for (const [name, value] of form) {
          edit.set(name, ["accessKeyId", "secretAccessKey", "sessionToken"].includes(name) ? "" : value)
        }
        assert.deepEqual(await configure(instanceAdmin, "save", edit), { ok: true })
        assert.equal(await selectImageWriteConfig(), null)
        assert.deepEqual(await configure(instanceAdmin, "enable", await revisionForm()), { ok: true })
        assert.equal((await selectImageWriteConfig())?.bucket, bucket)
        assert.deepEqual(await configure(instanceAdmin, "remove", await revisionForm()), { ok: true })
        assert.equal(await readInstanceStorage(), undefined)
        assert.equal(await selectImageWriteConfig(), null)
        assert.deepEqual(Buffer.from(await (await download(replacementCoverPath, coverQuery)).arrayBuffer()), png)
        assert.equal((await identity(logoUrl, manager)).status, 200)
        const remove = new FormData()
        remove.set("remove", "true")
        assert.equal((await update("workspace", workspaceId, manager, remove)).status, 200)
        assert.equal((await update("account", manager._id, manager, remove)).status, 200)
        assert.equal((await identity(logoUrl, manager)).status, 404)
        assert.equal((await identity(avatarUrl, manager)).status, 404)
      } finally {
        delete process.env.S3_BUCKET
        for (const url of trackedUrls) {
          const id = new ObjectId(url.split("/").at(-1)!)
          const file = await uploads.findOne({ _id: id })
          if (file?.location) await removeStoredImage(id.toHexString(), file.location)
        }
        for (const current of [
          (await db.collection<WorkspaceDoc>("workspaces").findOne({ _id: workspaceId }))?.logo,
          (await db.collection<UserDoc>("users").findOne({ _id: manager._id }))?.avatar,
        ]) if (current) await removeStoredImage(current.id.toHexString(), current.location)
      }
    })

    await t.test(
      "discussion surfaces and link editing use current context independently",
      async () => {
        const note = page("public-discussion", null, {
          shareSlug: "edit-discussion",
          shareView: "edit",
          readPermission: "link",
          writePermission: "link",
          commentsEnabled: true,
          publication: published("public-discussion", {
            commentsEnabled: false,
          }),
        })
        await notes.insertOne(note)
        const share = { surface: "share", address: "edit-discussion" } as const
        const publication = {
          surface: "publication",
          address: "/p/public-discussion",
        } as const
        assert.equal(
          (await loadDiscussionNote(share, outsider))?._id.toHexString(),
          note._id.toHexString(),
        )
        assert.equal(await loadDiscussionNote(publication, outsider), null)
        assert.equal(canWriteFromContext(outsider, note, null), false)
        assert.equal(
          canWriteFromContext(outsider, note, null, "stale-slug"),
          false,
        )
        assert.equal(
          canWriteFromContext(outsider, note, null, share.address),
          true,
        )
        assert.equal(
          canWriteFromContext(
            outsider,
            { ...note, shareView: "book" },
            null,
            share.address,
          ),
          false,
        )
        assert.equal(
          canWriteFromContext(member, note, { role: "member" }),
          true,
        )

        await notes.updateOne(
          { _id: note._id },
          {
            $set: {
              commentsEnabled: false,
              "publication.commentsEnabled": true,
            },
          },
        )
        assert.equal(await loadDiscussionNote(share, outsider), null)
        assert.equal(
          (await loadDiscussionNote(publication, outsider))?._id.toHexString(),
          note._id.toHexString(),
        )
        await notes.updateOne(
          { _id: note._id },
          { $set: { "publication.slug": "moved-discussion" } },
        )
        assert.equal(await loadDiscussionNote(publication, outsider), null)
        assert.ok(
          await loadDiscussionNote(
            { ...publication, address: "/p/moved-discussion" },
            outsider,
          ),
        )

        const comment = (
          body: string,
          seconds: number,
          patch: Partial<CommentDoc> = {},
        ): CommentDoc => ({
          _id: new ObjectId(),
          noteId: note._id,
          body,
          userId: outsider._id,
          createdAt: new Date(now.getTime() + seconds * 1000),
          ...patch,
        })
        await db
          .collection<CommentDoc>("comments")
          .insertMany([
            comment("publication", 2, { surface: "publication" }),
            comment("shared", 1, { surface: "share", userId: author._id }),
            comment("legacy share", 0),
          ])
        const noteId = note._id.toHexString()
        assert.deepEqual(
          (await getComments(noteId, "share", outsider._id.toHexString())).map(
            ({ body, canRemove }) => [body, canRemove],
          ),
          [
            ["legacy share", true],
            ["shared", false],
          ],
        )
        assert.deepEqual(
          (await getComments(noteId, "publication")).map(({ body }) => body),
          ["publication"],
        )

        const moved = { ...publication, address: "/p/moved-discussion" }
        assert.ok(await loadPostingNote(moved, outsider), "legacy audience defaults to signed-in")
        for (const [audience, allowed] of [
          ["workspace", [member, manager]],
          ["managers", [author, manager]],
        ] as const) {
          await notes.updateOne(
            { _id: note._id },
            { $set: { "publication.commentAudience": audience } },
          )
          for (const person of testUsers) {
            assert.equal(Boolean(await loadPostingNote(moved, person)), allowed.some((viewer) => viewer === person))
          }
        }
        const as = <T>(person: UserDoc, fn: () => T) => requestScope(request(moved.address, person), fn)
        assert.equal((await as(outsider, () => addCommentFor(noteId, "not allowed", moved))).ok, false)
        assert.equal((await as(manager, () => addCommentFor(noteId, "manager comment", moved))).ok, true)
        const publicComments = await getComments(noteId, "publication")
        assert.deepEqual(publicComments.map(({ body, canRemove }) => [body, canRemove]), [
          ["publication", false],
          ["manager comment", false],
        ])
        assert.equal((await as(member, () => deleteCommentFor(publicComments[0].id, moved))).ok, false)
        assert.equal((await as(outsider, () => deleteCommentFor(publicComments[0].id, moved))).ok, true)
        assert.equal((await as(author, () => deleteCommentFor(publicComments[1].id, moved))).ok, true)
      },
    )
  },
)
