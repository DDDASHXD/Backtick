import { emitPluginEvent } from "../plugins/jobs"
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"

import { ObjectId } from "mongodb"

import {
  folders,
  memberships,
  oid,
  webhookDeliveries,
  webhooks,
  workspaces,
  type FolderDoc,
  type NoteDoc,
  type UserDoc,
  type WebhookDoc,
  type WebhookEventType,
  type WorkspaceDoc,
} from "@/lib/db"
const MAX_WEBHOOKS_PER_WORKSPACE = 25
const DELIVERY_TIMEOUT_MS = 10_000
const RECENT_DELIVERIES = 20

export type PublicWebhook = {
  id: string
  workspaceId: string
  workspaceSlug: string
  workspaceName: string
  folderId: string | null
  folderName: string | null
  name: string
  url: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export type PublicWebhookDelivery = {
  id: string
  eventType: WebhookEventType
  success: boolean
  statusCode: number | null
  error: string | null
  durationMs: number
  createdAt: string
}

const toPublic = (
  doc: WebhookDoc,
  workspace: WorkspaceDoc,
  folderName: string | null,
): PublicWebhook => ({
  id: doc._id.toString(),
  workspaceId: doc.workspaceId.toString(),
  workspaceSlug: workspace.slug,
  workspaceName: workspace.name,
  folderId: doc.folderId?.toString() ?? null,
  folderName,
  name: doc.name,
  url: doc.url,
  active: doc.active,
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
})

export const signWebhookBody = (secret: string, body: string) => {
  const digest = createHmac("sha256", secret).update(body).digest("hex")
  return `sha256=${digest}`
}

export const verifyWebhookSignature = (secret: string, body: string, header: string | null) => {
  if (!header?.startsWith("sha256=")) return false
  const expected = signWebhookBody(secret, body)
  const left = Buffer.from(header)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

const isAllowedWebhookUrl = (value: string) => {
  try {
    const url = new URL(value)
    if (url.protocol === "https:") return true
    if (
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1")
    ) {
      return process.env.NODE_ENV !== "production"
    }
    return false
  } catch {
    return false
  }
}

const requireWebhookManager = async (user: UserDoc, workspaceSlug: string) => {
  const workspace = await (await workspaces()).findOne({ slug: workspaceSlug })
  if (!workspace) return { ok: false as const, error: "Workspace not found." }
  const membership = await (
    await memberships()
  ).findOne({ workspaceId: workspace._id, userId: user._id })
  if (!membership) return { ok: false as const, error: "Workspace not found." }
  if (membership.role === "member") {
    return { ok: false as const, error: "Only workspace owners and admins can manage webhooks." }
  }
  return { ok: true as const, workspace, membership }
}

export const listWebhooksForUser = async (user: UserDoc) => {
  const managed = await (
    await memberships()
  )
    .find({ userId: user._id, role: { $in: ["owner", "admin"] } })
    .toArray()
  if (!managed.length) return [] as PublicWebhook[]
  const workspaceIds = managed.map((row) => row.workspaceId)
  const [workspaceDocs, webhookDocs, folderDocs] = await Promise.all([
    (await workspaces()).find({ _id: { $in: workspaceIds } }).toArray(),
    (await webhooks()).find({ workspaceId: { $in: workspaceIds } }).sort({ createdAt: -1 }).toArray(),
    (await folders()).find({ workspaceId: { $in: workspaceIds } }).project({ _id: 1, name: 1 }).toArray(),
  ])
  const workspaceById = new Map(workspaceDocs.map((row) => [row._id.toString(), row]))
  const folderNameById = new Map(folderDocs.map((row) => [row._id.toString(), row.name]))
  return webhookDocs
    .map((doc) => {
      const workspace = workspaceById.get(doc.workspaceId.toString())
      if (!workspace) return null
      return toPublic(
        doc,
        workspace,
        doc.folderId ? folderNameById.get(doc.folderId.toString()) ?? "Folder" : null,
      )
    })
    .filter((row): row is PublicWebhook => Boolean(row))
}

export const listWebhookDeliveries = async (user: UserDoc, webhookId: string) => {
  const id = oid(webhookId)
  if (!id) return { ok: false as const, error: "Webhook not found." }
  const doc = await (await webhooks()).findOne({ _id: id })
  if (!doc) return { ok: false as const, error: "Webhook not found." }
  const workspace = await (await workspaces()).findOne({ _id: doc.workspaceId })
  if (!workspace) return { ok: false as const, error: "Webhook not found." }
  const loaded = await requireWebhookManager(user, workspace.slug)
  if (!loaded.ok) return loaded
  const rows = await (
    await webhookDeliveries()
  )
    .find({ webhookId: id })
    .sort({ createdAt: -1 })
    .limit(RECENT_DELIVERIES)
    .toArray()
  return {
    ok: true as const,
    deliveries: rows.map(
      (row): PublicWebhookDelivery => ({
        id: row._id.toString(),
        eventType: row.eventType,
        success: row.success,
        statusCode: row.statusCode,
        error: row.error,
        durationMs: row.durationMs,
        createdAt: row.createdAt.toISOString(),
      }),
    ),
  }
}

export const createWebhookFor = async (
  user: UserDoc,
  input: { workspaceSlug: string; name: string; url: string; folderId?: string | null },
) => {
  const loaded = await requireWebhookManager(user, input.workspaceSlug)
  if (!loaded.ok) return loaded
  const name = input.name.trim().slice(0, 80)
  if (!name) return { ok: false as const, error: "Enter a name." }
  const url = input.url.trim()
  if (!isAllowedWebhookUrl(url)) {
    return {
      ok: false as const,
      error:
        process.env.NODE_ENV === "production"
          ? "Enter a public HTTPS URL."
          : "Enter an HTTPS URL, or http://localhost for local testing.",
    }
  }
  let folderId: ObjectId | null = null
  let folderName: string | null = null
  if (input.folderId) {
    const folderObject = oid(input.folderId)
    const folder = folderObject
      ? await (
          await folders()
        ).findOne({
          _id: folderObject,
          workspaceId: loaded.workspace._id,
          deletedAt: null,
        })
      : null
    if (!folder) return { ok: false as const, error: "Folder not found." }
    folderId = folder._id
    folderName = folder.name
  }
  const count = await (await webhooks()).countDocuments({ workspaceId: loaded.workspace._id })
  if (count >= MAX_WEBHOOKS_PER_WORKSPACE) {
    return { ok: false as const, error: `This workspace already has ${MAX_WEBHOOKS_PER_WORKSPACE} webhooks.` }
  }
  const now = new Date()
  const secret = randomBytes(24).toString("base64url")
  const doc: WebhookDoc = {
    _id: new ObjectId(),
    workspaceId: loaded.workspace._id,
    folderId,
    name,
    url,
    secret,
    active: true,
    createdBy: user._id,
    createdAt: now,
    updatedAt: now,
  }
  await (await webhooks()).insertOne(doc)
  return {
    ok: true as const,
    webhook: toPublic(doc, loaded.workspace, folderName),
    secret,
  }
}

export const updateWebhookFor = async (
  user: UserDoc,
  webhookId: string,
  input: { name?: string; url?: string; active?: boolean },
) => {
  const id = oid(webhookId)
  if (!id) return { ok: false as const, error: "Webhook not found." }
  const doc = await (await webhooks()).findOne({ _id: id })
  if (!doc) return { ok: false as const, error: "Webhook not found." }
  const workspace = await (await workspaces()).findOne({ _id: doc.workspaceId })
  if (!workspace) return { ok: false as const, error: "Webhook not found." }
  const loaded = await requireWebhookManager(user, workspace.slug)
  if (!loaded.ok) return loaded

  const $set: Partial<WebhookDoc> = { updatedAt: new Date() }
  if (input.name !== undefined) {
    const name = input.name.trim().slice(0, 80)
    if (!name) return { ok: false as const, error: "Enter a name." }
    $set.name = name
  }
  if (input.url !== undefined) {
    const url = input.url.trim()
    if (!isAllowedWebhookUrl(url)) {
      return { ok: false as const, error: "Enter a valid webhook URL." }
    }
    $set.url = url
  }
  if (input.active !== undefined) $set.active = input.active

  await (await webhooks()).updateOne({ _id: id }, { $set })
  const updated = await (await webhooks()).findOne({ _id: id })
  if (!updated) return { ok: false as const, error: "Webhook not found." }
  const folderName = updated.folderId
    ? (
        await (await folders()).findOne(
          { _id: updated.folderId },
          { projection: { name: 1 } },
        )
      )?.name ?? null
    : null
  return { ok: true as const, webhook: toPublic(updated, workspace, folderName) }
}

export const deleteWebhookFor = async (user: UserDoc, webhookId: string) => {
  const id = oid(webhookId)
  if (!id) return { ok: false as const, error: "Webhook not found." }
  const doc = await (await webhooks()).findOne({ _id: id })
  if (!doc) return { ok: false as const, error: "Webhook not found." }
  const workspace = await (await workspaces()).findOne({ _id: doc.workspaceId })
  if (!workspace) return { ok: false as const, error: "Webhook not found." }
  const loaded = await requireWebhookManager(user, workspace.slug)
  if (!loaded.ok) return loaded
  await (await webhooks()).deleteOne({ _id: id })
  return { ok: true as const }
}

const postDelivery = async (
  webhook: WebhookDoc,
  eventType: WebhookEventType,
  payload: Record<string, unknown>,
) => {
  const deliveryId = new ObjectId()
  const bodyObject = {
    id: deliveryId.toString(),
    type: eventType,
    createdAt: new Date().toISOString(),
    ...payload,
  }
  const body = JSON.stringify(bodyObject)
  const signature = signWebhookBody(webhook.secret, body)
  const started = Date.now()
  let statusCode: number | null = null
  let success = false
  let error: string | null = null
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS)
    const response = await fetch(webhook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Backtick-Webhooks/1.0",
        "X-Backtick-Event": eventType,
        "X-Backtick-Delivery": deliveryId.toString(),
        "X-Backtick-Signature": signature,
      },
      body,
      signal: controller.signal,
    })
    clearTimeout(timer)
    statusCode = response.status
    success = response.status >= 200 && response.status < 300
    if (!success) error = `HTTP ${response.status}`
  } catch (err) {
    error = err instanceof Error ? err.message : "Delivery failed."
  }
  const durationMs = Date.now() - started
  await (
    await webhookDeliveries()
  ).insertOne({
    _id: deliveryId,
    webhookId: webhook._id,
    workspaceId: webhook.workspaceId,
    eventType,
    payload: bodyObject,
    statusCode,
    success,
    error,
    durationMs,
    createdAt: new Date(),
  })
  return { success, statusCode, error, durationMs, id: deliveryId.toString() }
}

export const pingWebhookFor = async (user: UserDoc, webhookId: string) => {
  const id = oid(webhookId)
  if (!id) return { ok: false as const, error: "Webhook not found." }
  const doc = await (await webhooks()).findOne({ _id: id })
  if (!doc) return { ok: false as const, error: "Webhook not found." }
  const workspace = await (await workspaces()).findOne({ _id: doc.workspaceId })
  if (!workspace) return { ok: false as const, error: "Webhook not found." }
  const loaded = await requireWebhookManager(user, workspace.slug)
  if (!loaded.ok) return loaded
  const result = await postDelivery(doc, "ping", {
    workspace: { id: workspace._id.toString(), slug: workspace.slug, name: workspace.name },
  })
  return { ok: true as const, ...result }
}

const parentMap = (folders: { id: string; parentId: string | null }[]) =>
  new Map(folders.map((folder) => [folder.id, folder.parentId]))

/** True when targetFolderId is the scope folder or one of its descendants. */
export const folderInWebhookScope = (
  scopeFolderId: string,
  targetFolderId: string | null,
  folders: { id: string; parentId: string | null }[],
) => {
  if (!targetFolderId) return false
  const parents = parentMap(folders)
  let current: string | null = targetFolderId
  const seen = new Set<string>()
  while (current && !seen.has(current)) {
    if (current === scopeFolderId) return true
    seen.add(current)
    current = parents.get(current) ?? null
  }
  return false
}

export const webhookMatchesScope = (
  webhook: Pick<WebhookDoc, "folderId">,
  noteFolderId: string | null,
  folderTree: { id: string; parentId: string | null }[],
) => {
  if (!webhook.folderId) return true
  return folderInWebhookScope(webhook.folderId.toString(), noteFolderId, folderTree)
}

type EmitTarget =
  | {
      type: "note"
      event: Exclude<WebhookEventType, "ping" | "folder.created" | "folder.updated" | "folder.trashed" | "folder.restored">
      workspace: WorkspaceDoc
      note: Pick<NoteDoc, "_id" | "folderId" | "title">
    }
  | {
      type: "folder"
      event: "folder.created" | "folder.updated" | "folder.trashed" | "folder.restored"
      workspace: WorkspaceDoc
      folder: Pick<FolderDoc, "_id" | "parentId" | "name">
    }

export const emitWorkspaceWebhook = async (target: EmitTarget) => {
  const hooks = await (
    await webhooks()
  )
    .find({ workspaceId: target.workspace._id, active: true })
    .toArray()
  if (!hooks.length) return

  const folderDocs = hooks.some((hook) => hook.folderId)
    ? await (await folders()).find({ workspaceId: target.workspace._id }).toArray()
    : []
  const tree = folderDocs.map((folder) => ({
    id: folder._id.toString(),
    parentId: folder.parentId?.toString() ?? null,
  }))

  for (const hook of hooks) {
    if (hook.folderId) {
      if (target.type === "note") {
        if (!webhookMatchesScope(hook, target.note.folderId?.toString() ?? null, tree)) {
          continue
        }
      } else if (
        !folderInWebhookScope(hook.folderId.toString(), target.folder._id.toString(), tree)
      ) {
        continue
      }
    }

    const payload =
      target.type === "note"
        ? {
            workspace: {
              id: target.workspace._id.toString(),
              slug: target.workspace.slug,
              name: target.workspace.name,
            },
            note: {
              id: target.note._id.toString(),
              folderId: target.note.folderId?.toString() ?? null,
              title: target.note.title,
            },
          }
        : {
            workspace: {
              id: target.workspace._id.toString(),
              slug: target.workspace.slug,
              name: target.workspace.name,
            },
            folder: {
              id: target.folder._id.toString(),
              parentId: target.folder.parentId?.toString() ?? null,
              name: target.folder.name,
            },
          }

    void postDelivery(hook, target.event, payload).catch(() => undefined)
  }
}

export const emitNoteWebhook = (
  event: "note.created" | "note.updated" | "note.trashed" | "note.restored",
  workspace: WorkspaceDoc,
  note: Pick<NoteDoc, "_id" | "folderId" | "title">,
  actor?:string,
) => {
  void emitPluginEvent(workspace._id.toString(), event,note._id.toString(),actor).catch(() => console.error("Plugin event unavailable"))
  void emitWorkspaceWebhook({ type: "note", event, workspace, note })
}

export const emitFolderWebhook = (
  event: "folder.created" | "folder.updated" | "folder.trashed" | "folder.restored",
  workspace: WorkspaceDoc,
  folder: Pick<FolderDoc, "_id" | "parentId" | "name">,
) => {
  void emitPluginEvent(workspace._id.toString(), event,folder._id.toString()).catch(() => console.error("Plugin event unavailable"))
  void emitWorkspaceWebhook({ type: "folder", event, workspace, folder })
}
