import {liveAccess,isGrant} from "@/lib/server/grants"
import {pendingMentions} from "@/lib/server/mentions"
import type { IncomingMessage, Server as HttpServer, ServerResponse } from "node:http"
import * as Y from "yjs"
import { Hocuspocus, Server } from "@hocuspocus/server"

import {
  AUTO_SNAPSHOT_MS,
  CONTENT_FIELD,
  collabPath,
  noteIdFromRoom,
  noteRoomName,
} from "@/lib/collab/config"
import {
  encodeYjsState,
  hydrateNoteDocument,
  markdownState,
  mergeStoredState,
  readNoteMarkdown,
} from "@/lib/collab/document-state"
import { showMcpEditor } from "@/lib/collab/mcp-presence"
import { mcpNotificationSecret } from "@/lib/collab/notify-mcp"
import { setCollabRuntime } from "@/lib/collab/runtime"
import { verifyCollabToken, type CollabTokenPayload } from "@/lib/collab/token"
import { ensureVersionIndexes, insertNoteVersion } from "@/lib/collab/versions"
import { sessionSecret } from "@/lib/cookie"
import { memberships, notes, oid, toNote, workspaces, type NoteDoc } from "@/lib/db"
import { canReadNote,canWriteNote } from "@/lib/permissions"
import { noteTitleFromMarkdown } from "@/lib/note-title"
import { emitNoteWebhook } from "@/lib/server/webhooks"

type RoomMeta = {
  dirty: boolean
  lastSnapshotAt: number
  snapshotTimer: ReturnType<typeof setTimeout> | null
}

const rooms = new Map<string, RoomMeta>()

const roomMeta = (documentName: string) => {
  let meta = rooms.get(documentName)
  if (!meta) {
    meta = { dirty: false, lastSnapshotAt: 0, snapshotTimer: null }
    rooms.set(documentName, meta)
  }
  return meta
}

const flushNote = async (
  documentName: string,
  document: Y.Doc,
): Promise<Pick<NoteDoc, "content" | "revision"> | null> => {
  const noteId = noteIdFromRoom(documentName)
  const id = noteId ? oid(noteId) : null
  if (!id) return null
  const existing = await (await notes()).findOne(
    { _id: id, deletedAt: null },
    { projection: { documentType:1,pendingMentions:1,autoTitle: 1, revision: 1, yjsState: 1, content: 1 } }
  )
  if (!existing) return null
  // An MCP commit can beat its notification or race a debounced room save.
  if (existing.yjsState) mergeStoredState(document, existing.yjsState)
  const content = existing.documentType ? existing.content : readNoteMarkdown(document)
  const yjsState = encodeYjsState(document)
  if (existing.content === content && existing.yjsState &&
    Buffer.from(existing.yjsState.value()).equals(yjsState.value())) return existing
  if (existing.documentType) {
    const saved=await (await notes()).updateOne({_id:id,revision:existing.revision,deletedAt:null},{$set:{yjsState}})
    return saved.matchedCount ? existing : flushNote(documentName,document)
  }
  const $set: Record<string, unknown> = {
    content,
    pendingMentions:pendingMentions(existing,content),
    yjsState,
    updatedAt: new Date(),
  }
  if (existing.autoTitle === true) {
    $set.title = noteTitleFromMarkdown(content)
  }
  const updated = await (await notes()).findOneAndUpdate(
    { _id: id, deletedAt: null, revision: existing.revision },
    { $set, $inc: { revision: 1 } },
    { returnDocument: "after" }
  )
  if (!updated) return flushNote(documentName, document)
  const workspace = await (await workspaces()).findOne({ _id: updated.workspaceId })
  if (workspace) emitNoteWebhook("note.updated", workspace, updated)
  if (updated.gitSync?.autoSync) {
    void import("@/lib/server/git-sync").then(({ maybeAutoPushNote }) =>
      maybeAutoPushNote(updated._id),
    )
  }
  return updated
}

const maybeAutoSnapshot = async (documentName: string, document: Y.Doc, force = false) => {
  const noteId = noteIdFromRoom(documentName)
  const id = noteId ? oid(noteId) : null
  if (!id) return
  const meta = roomMeta(documentName)
  if (!meta.dirty && !force) return
  const now = Date.now()
  if (!force && now - meta.lastSnapshotAt < AUTO_SNAPSHOT_MS) return
  const note = await flushNote(documentName, document)
  if (!note) return
  await insertNoteVersion({
    noteId: id,
    content: note.content,
    revision: note.revision,
    kind: "auto",
    label: null,
    createdBy: null,
  })
  meta.dirty = false
  meta.lastSnapshotAt = now
}

const scheduleSnapshot = (documentName: string, document: Y.Doc) => {
  const meta = roomMeta(documentName)
  meta.dirty = true
  if (meta.snapshotTimer) return
  meta.snapshotTimer = setTimeout(() => {
    meta.snapshotTimer = null
    void maybeAutoSnapshot(documentName, document)
  }, AUTO_SNAPSHOT_MS)
}

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString("utf8")
}

/** Stop Hocuspocus's default request/upgrade handler without treating it as an error. */
const stopDefault = () => {
  throw undefined
}

export type CollabServerHandles = {
  flushLiveNote?: (id:string)=>Promise<void>
  recheckAccess: () => Promise<void>
  hocuspocus: Hocuspocus
  listen: (port: number, hostname?: string) => Promise<HttpServer>
  syncMcpEdit: (noteId: string) => Promise<void>
  replaceLiveContent: (noteId: string, content: string) => Promise<void>
  destroy: () => Promise<void>
}

export const createCollabServer = async (): Promise<CollabServerHandles> => {
  await ensureVersionIndexes()

  const path = collabPath()
  let replaceLiveContent: (noteId: string, content: string) => Promise<void> = async () => {
    throw new Error("Collaboration server is not ready.")
  }

  async function allowed(payload:CollabTokenPayload){
    if(!payload.access)return true
    if(isGrant(payload.access)){
      const grant=await liveAccess(payload.noteId,oid(payload.userId),payload.access)
      return !!grant && (!payload.canWrite||grant.write)
    }
    const note=await (await notes()).findOne({_id:oid(payload.noteId)!,deletedAt:null,shareSlug:payload.access})
    const userId=oid(payload.userId)
    if(!note||!userId)return false
    const membership=await (await memberships()).findOne({workspaceId:note.workspaceId,userId})
    const record=toNote(note,false)
    const viewer={id:payload.userId}
    return canReadNote(viewer,record,membership)&&(!payload.canWrite||note.shareView==="edit"&&canWriteNote(viewer,record,membership))
  }
  async function recheckAccess(){
    await Promise.all([...hocuspocus.documents.values()].flatMap(doc=>doc.getConnections().map(async connection=>{
      if(connection.context?.access && !await allowed(connection.context).catch(()=>false))connection.close()
    })))
  }
  const server = new Server({
    quiet: true,
    stopOnSignals: false,
    debounce: 2_000,
    maxDebounce: 10_000,
    async onAuthenticate({ token, documentName, connectionConfig }) {
      const payload = await verifyCollabToken(token)
      if (!payload) throw new Error("Invalid collaboration token.")
      if (noteIdFromRoom(documentName) !== payload.noteId) {
        throw new Error("Token does not match this note.")
      }
      const id = oid(payload.noteId)
      if (!id) throw new Error("Invalid note.")
      const note = await (await notes()).findOne({ _id: id, deletedAt: null })
      if (!note) throw new Error("Note not found.")
      if (!await allowed(payload))throw new Error("Access expired.")
      if (!payload.canWrite) connectionConfig.readOnly = true
      return payload satisfies CollabTokenPayload
    },
    async beforeHandleMessage({context}) {
      if(context?.access && !await allowed(context)) throw new Error("Access expired.")
    },
    async onLoadDocument({ document, documentName }) {
      const noteId = noteIdFromRoom(documentName)
      const id = noteId ? oid(noteId) : null
      if (!id) return document
      const note = await (await notes()).findOne(
        { _id: id, deletedAt: null },
        { projection: { documentType:1,content: 1, yjsState: 1 } }
      )
      if (!note) return document
      if (note.documentType) {
        if(note.yjsState) mergeStoredState(document,note.yjsState)
        return document
      }
      // Establish the shared item IDs before exposing the room to any client.
      if (!note.yjsState && note.content) {
        const state = markdownState({}, note.content)
        const seeded = await (await notes()).updateOne(
          { _id: id, deletedAt: null, content: note.content, yjsState: { $exists: false } },
          { $set: { yjsState: state } }
        )
        if (!seeded.matchedCount) {
          const latest = await (await notes()).findOne({ _id: id, deletedAt: null })
          if (!latest?.yjsState) throw new Error("Note changed during load. Reconnect.")
          hydrateNoteDocument(document, latest)
          return document
        }
        note.yjsState = state
      }
      hydrateNoteDocument(document, note)
      return document
    },
    async onChange({ documentName, document }) {
      scheduleSnapshot(documentName, document)
    },
    async onStoreDocument({ documentName, document }) {
      await flushNote(documentName, document)
      roomMeta(documentName).dirty = true
    },
    async onDisconnect({ documentName, document, clientsCount }) {
      if (clientsCount > 0) return
      const meta = roomMeta(documentName)
      if (meta.snapshotTimer) {
        clearTimeout(meta.snapshotTimer)
        meta.snapshotTimer = null
      }
      await maybeAutoSnapshot(documentName, document, true)
      rooms.delete(documentName)
    },
    async onUpgrade({ request, socket }) {
      const url = new URL(request.url ?? "/", "http://localhost")
      if (url.pathname !== path) {
        socket.destroy()
        stopDefault()
      }
    },
    async onRequest({ request, response }: { request: IncomingMessage; response: ServerResponse }) {
      const url = new URL(request.url ?? "/", "http://localhost")
      if (url.pathname === "/health") {
        response.writeHead(200)
        response.end("ok")
        stopDefault()
      }
      if(request.method==="POST" && url.pathname==="/internal/recheck-access" && request.headers["x-backtick-collab-secret"]===sessionSecret()){
        await recheckAccess()
        response.writeHead(200)
        response.end("ok")
        stopDefault()
      }
      if (request.method === "POST" && ["/internal/apply-content", "/internal/mcp-edit"].includes(url.pathname)) {
        const auth = request.headers["x-backtick-collab-secret"]
        const mcp = url.pathname === "/internal/mcp-edit"
        if (auth !== (mcp ? mcpNotificationSecret() : sessionSecret())) {
          response.writeHead(401)
          response.end("unauthorized")
          stopDefault()
        }
        try {
          const body = JSON.parse(await readBody(request)) as {
            noteId?: string
            content?: string
          }
          if (typeof body.noteId !== "string" || !oid(body.noteId) || (!mcp && typeof body.content !== "string")) {
            response.writeHead(400)
            response.end("bad request")
            stopDefault()
          }
          if (mcp) await syncMcpEdit(body.noteId!)
          else await replaceLiveContent(body.noteId!, body.content!)
          response.writeHead(200)
          response.end("ok")
        } catch (error) {
          if (response.headersSent) throw error
          response.writeHead(500)
          response.end(error instanceof Error ? error.message : "error")
        }
        stopDefault()
      }
      response.writeHead(404)
      response.end()
      stopDefault()
    },
  })

  const hocuspocus = server.hocuspocus

  const syncMcpEdit = async (noteId: string) => {
    const room = noteRoomName(noteId)
    const document = hocuspocus.documents.get(room) ?? await hocuspocus.loadingDocuments.get(room)
    if (!document || document.isDestroyed) return
    const note = await (await notes()).findOne(
      { _id: oid(noteId)!, deletedAt: null },
      { projection: { yjsState: 1 } },
    )
    if (!note || document.isDestroyed) return
    showMcpEditor(document.awareness)
    if (note.yjsState) mergeStoredState(document, note.yjsState)
  }

  replaceLiveContent = async (noteId: string, content: string) => {
    const documentName = noteRoomName(noteId)
    const id = oid(noteId)
    const connection = await hocuspocus.openDirectConnection(documentName, {
      userId: "system",
      name: "system",
      canWrite: true,
    })
    try {
      let yjsState: ReturnType<typeof encodeYjsState> | null = null
      await connection.transact((document) => {
        const text = document.getText(CONTENT_FIELD)
        text.delete(0, text.length)
        if (content) text.insert(0, content)
        yjsState = encodeYjsState(document)
      })
      roomMeta(documentName).dirty = true
      if (id && yjsState) {
        await (await notes()).updateOne(
          { _id: id, deletedAt: null },
          { $set: { yjsState } }
        )
      }
    } finally {
      await connection.disconnect()
    }
  }

  const checkTimer=setInterval(()=>void recheckAccess(),5000)
  checkTimer.unref()
  const handles: CollabServerHandles = {
    recheckAccess,
    hocuspocus,
    async flushLiveNote(id) {
      const room = noteRoomName(id)
      const doc = hocuspocus.documents.get(room)
      if (doc && !doc.isDestroyed) await flushNote(room, doc)
    },
    listen: async (port: number, hostname = "0.0.0.0") => {
      server.configuration.address = hostname
      server.configuration.port = port
      await server.listen(port)
      return server.httpServer
    },
    syncMcpEdit,
    replaceLiveContent,
    destroy: async () => {
      clearInterval(checkTimer)
      hocuspocus.closeConnections()
      await Promise.all([...hocuspocus.documents].map(([room,doc])=>flushNote(room,doc)))
      for (const meta of rooms.values()) {
        if (meta.snapshotTimer) clearTimeout(meta.snapshotTimer)
      }
      rooms.clear()
      await server.destroy()
    },
  }
  setCollabRuntime(handles)
  return handles
}

/** Apply Markdown to the note document and any live collaboration room. */
export const applyNoteContent = async (noteId: string, content: string) => {
  const id = oid(noteId)
  if (!id) return { ok: false as const, error: "Invalid note." }
  const existing = await (await notes()).findOne(
    { _id: id, deletedAt: null },
    { projection: { content:1,pendingMentions:1,autoTitle: 1,documentType:1 } }
  )
  if (!existing) return { ok: false as const, error: "Note not found." }
  if(existing.documentType) return {ok:false as const,error:"Use the document provider to restore this version."}
  const $set: Record<string, unknown> = { content, pendingMentions:pendingMentions(existing,content), updatedAt: new Date() }
  if (existing.autoTitle === true) $set.title = noteTitleFromMarkdown(content)
  // Drop CRDT state so the next room load seeds from this Markdown instead of
  // resurrecting a stale Yjs document that disagrees with `content`.
  const updated = await (await notes()).findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set, $unset: { yjsState: "" }, $inc: { revision: 1 } },
    { returnDocument: "after" }
  )
  if (!updated) return { ok: false as const, error: "Note not found." }

  const { getCollabRuntime } = await import("@/lib/collab/runtime")
  const runtime = getCollabRuntime()
  if (runtime) {
    try {
      await runtime.replaceLiveContent(noteId, content)
    } catch {
      // Room may not be loaded; DB write is enough for the next join.
    }
  } else if (process.env.COLLAB_INTERNAL_URL) {
    try {
      await fetch(new URL("/internal/apply-content", process.env.COLLAB_INTERNAL_URL), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-backtick-collab-secret": sessionSecret(),
        },
        body: JSON.stringify({ noteId, content }),
      })
    } catch {
      // Best-effort live push.
    }
  }
  return { ok: true as const, note: updated }
}
