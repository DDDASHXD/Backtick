import { setTimeout as sleep } from "node:timers/promises"
import { ObjectId, type Collection } from "mongodb"
import type { NoteDoc } from "../db"
import type { NoteHit } from "../actions/note-search"
import { canReadNote } from "../permissions"
import type { WorkspaceRole } from "../types"

export function indexPath() {
  const index = process.env.MEILI_INDEX || "backtick_notes"
  if (!/^[a-zA-Z0-9_-]+$/.test(index)) throw new Error("Invalid MEILI_INDEX")
  return "/indexes/" + index
}

export async function meili<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const { MEILI_HOST, MEILI_MASTER_KEY } = process.env
  if (!MEILI_HOST || !MEILI_MASTER_KEY) throw new Error("Set MEILI_HOST and MEILI_MASTER_KEY")
  const response = await fetch(MEILI_HOST.replace(/\/$/, "") + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${MEILI_MASTER_KEY}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`Meilisearch ${method} ${path}: ${response.status}`)
  return response.json()
}

export async function submit(path: string, method: string, body: unknown) {
  const { taskUid } = await meili<{ taskUid: number }>(path, method, body)
  for (;;) {
    await sleep(100)
    const task = await meili<{ status: string; error?: { code: string } }>(`/tasks/${taskUid}`)
    if (task.status === "succeeded") return
    if (task.status !== "enqueued" && task.status !== "processing")
      throw new Error(`Meilisearch task ${taskUid}: ${task.error?.code ?? task.status}`)
  }
}

export function version(
  note: Pick<NoteDoc, "updatedAt" | "revision" | "workspaceId" | "readPermission" | "createdBy">
) {
  return [
    note.updatedAt.getTime(),
    note.revision,
    note.workspaceId,
    note.readPermission,
    note.createdBy,
  ].join(":")
}

const open = "\uE000",
  close = "\uE001"
function excerpt(text: string) {
  const start = text.indexOf(open),
    end = text.indexOf(close, start + 1)
  if (start < 0 || end < 0) return
  return {
    before: text.slice(0, start).slice(-24),
    match: text.slice(start + 1, end).slice(0, 60),
    after: text
      .slice(end + 1)
      .replace(/[\uE000\uE001]/gu, "")
      .slice(0, 80),
  }
}

type Hit = { id: string; version: string; _formatted?: { body?: string } }

// Meilisearch narrows candidates. MongoDB remains authoritative even during index lag.
export async function searchNotes(
  collection: Collection<NoteDoc>,
  workspaceId: ObjectId,
  userId: ObjectId,
  role: WorkspaceRole,
  query: string
) {
  const memberFilter =
    role === "admin" || role === "owner" ? "" : ` AND (access != owner OR author = "${userId}")`
  const { hits } = await meili<{ hits: Hit[] }>(indexPath() + "/search", "POST", {
    q: query.slice(0, 256),
    filter: `workspace = "${workspaceId}"${memberFilter}`,
    limit: 50,
    matchingStrategy: "all",
    attributesToRetrieve: ["id", "version"],
    attributesToCrop: ["body:16"],
    attributesToHighlight: ["body"],
    highlightPreTag: open,
    highlightPostTag: close,
  })
  if (!hits.length) return []
  const rows = await collection
    .find({ workspaceId, deletedAt: null, _id: { $in: hits.map((hit) => new ObjectId(hit.id)) } })
    .project<NoteDoc>({ content: 0, yjsState: 0, documentData: 0, documentSearch: 0, customCss: 0 })
    .toArray()
  const byId = new Map(rows.map((row) => [row._id.toString(), row]))
  return hits.flatMap((hit, i) => {
    const row = byId.get(hit.id)
    if (
      !row ||
      hit.version !== version(row) ||
      !canReadNote(
        { id: userId.toString() },
        { ...row, createdBy: row.createdBy.toString(), deletedAt: null },
        { role }
      )
    )
      return []
    const result: NoteHit = {
      id: "note:" + hit.id,
      score: 1.55 - i / 100,
      excerpt: excerpt(hit._formatted?.body ?? ""),
    }
    return [{ row, result }]
  })
}
