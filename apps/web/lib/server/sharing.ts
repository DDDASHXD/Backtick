"use server"
import { randomBytes } from "node:crypto"
import { ObjectId } from "mongodb"
import {
  folders,
  notes,
  oid,
  memberships,
  users,
  workspaces,
  toNote,
} from "@/lib/db"
import { canManageNote } from "@/lib/permissions"
import { sessionSecret } from "@/lib/cookie"
import { getCollabRuntime } from "@/lib/collab/runtime"
import { summarizeDocument } from "@/lib/plugins/documents"
import { getCurrentUser } from "./session"
import {
  grants,
  grantContext,
  isGrant,
  itemPath,
  scopeFor,
  type Kind,
} from "./grants"
import { newNoteDocument } from "./new-note"
import { withPublicAddressLock, withDocumentLock } from "./publication-lock"
import { uniqueFolderSlug } from "./store"

type Change = {
  recipient: string | null
  access: "read" | "write" | "remove"
  rotate?: boolean
}
export async function sharing(kind: Kind, id: string, change?: Change) {
  const user = await getCurrentUser()
  const target = typeof id === "string" ? oid(id) : null
  if (!user || !target || !(kind === "note" || kind === "folder")) return null
  const query = { _id: target, deletedAt: null }
  const note = kind === "note" ? await (await notes()).findOne(query) : null
  const workspaceId =
    kind === "folder"
      ? (await (await folders()).findOne(query))?.workspaceId
      : note?.workspaceId
  if (!workspaceId) return null
  const membership = await (
    await memberships()
  ).findOne({ workspaceId, userId: user._id })
  if (
    !membership ||
    !(note
      ? canManageNote({ id: String(user._id) }, toNote(note, false), membership)
      : membership.role === "admin" || membership.role === "owner")
  )
    return null
  const collection = await grants()
  if (change) {
    if (!["read", "write", "remove"].includes(change.access)) return null
    const recipient =
      typeof change.recipient === "string" ? oid(change.recipient) : null
    if (change.recipient !== null && (!recipient || recipient.equals(user._id)))
      return null
    if (
      recipient &&
      change.access !== "remove" &&
      !(await (
        await users()
      ).findOne({ _id: recipient, disabled: { $ne: true } }))
    )
      return null
    const _id = kind + ":" + target + ":" + (recipient ?? "link")
    if (change.access === "remove") await collection.deleteOne({ _id })
    else {
      const token = randomBytes(24).toString("hex")
      await collection.updateOne(
        { _id },
        {
          $set: {
            workspaceId,
            recipient,
            target,
            kind,
            write: change.access === "write",
            ...(!recipient && change.rotate ? { token } : {}),
          },
          ...(!recipient && !change.rotate ? { $setOnInsert: { token } } : {}),
        },
        { upsert: true },
      )
    }
    const runtime = getCollabRuntime()
    if (runtime) await runtime.recheckAccess()
    else if (process.env.COLLAB_INTERNAL_URL)
      await fetch(
        new URL("/internal/recheck-access", process.env.COLLAB_INTERNAL_URL),
        {
          method: "POST",
          headers: { "x-backtick-collab-secret": sessionSecret() },
          signal: AbortSignal.timeout(2000),
        },
      ).catch(() => {}) // periodic checks cover missed notifications
  }
  const list = await collection.find({ kind, target }).toArray()
  const people = await (
    await users()
  )
    .find(
      { _id: { $in: list.flatMap((g) => (g.recipient ? [g.recipient] : [])) } },
      { projection: { name: 1, email: 1 } },
    )
    .toArray()
  const link = list.find((g) => g.token)
  return {
    people: people.map((p) => ({
      id: String(p._id),
      name: p.name,
      email: p.email,
      write: !!list.find((g) => g.recipient?.equals(p._id))?.write,
    })),
    link: link?.token
      ? {
          path: itemPath(grantContext(link.token), kind, String(target)),
          write: link.write,
        }
      : null,
  }
}

export async function createSharedItem(
  parentId: string,
  context: string,
  kind: Kind,
  name: string,
) {
  const parent = typeof parentId === "string" ? oid(parentId) : null
  if (
    !parent ||
    !isGrant(context) ||
    typeof name !== "string" ||
    !name.trim() ||
    !["folder", "note"].includes(kind)
  )
    return null
  const folder = await (
    await folders()
  ).findOne({ _id: parent, deletedAt: null })
  if (!folder) return null
  const { workspaceId } = folder
  const user = await getCurrentUser()
  const scope = await scopeFor(workspaceId, user?._id ?? null, context)
  if (!scope.folder(parent).write) return null
  const workspace = await (await workspaces()).findOne({ _id: workspaceId })
  if (!workspace) return null
  const _id = new ObjectId()
  if (kind === "folder") {
    const title = name.trim().slice(0, 120)
    const created = await withPublicAddressLock(async () => {
      const slug = await uniqueFolderSlug(workspaceId, parent, title)
      await (
        await folders()
      ).insertOne({
        _id,
        workspaceId,
        parentId: parent,
        name: title,
        slug,
        siteSlug: null,
        siteIndexNoteId: null,
        publishedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      })
      return true
    })
    if (!created) return null
  } else {
    const title = name.trim().slice(0, 200)
    await (
      await notes()
    ).insertOne({
      ...newNoteDocument(
        _id,
        workspaceId,
        scope.member && user ? user._id : workspace.ownerId,
        parent,
      ),
      title,
      content: "# " + title + "\n",
    })
  }
  return itemPath(context, kind, String(_id))
}

type Choice = {
  id: string
  title: string
  path: string
  type: string
  href: string
}
export async function internalLinks(
  sourceId: string,
  context: string | undefined,
  request?: { title: string; id?: string },
): Promise<{ items: Choice[] } | { href: string } | { error: string }> {
  const denied = {
    error: "This document is unavailable or you don’t have access.",
  }
  const _id = typeof sourceId === "string" ? oid(sourceId) : null
  if (!_id || (context !== undefined && typeof context !== "string"))
    return denied
  const collection = await notes()
  const source = await collection.findOne({ _id, deletedAt: null })
  if (!source) return denied
  const user = await getCurrentUser()
  const { workspaceId, folderId } = source
  const workspace = await (await workspaces()).findOne({ _id: workspaceId })
  const key = isGrant(context) ? context : grantContext()
  const scope = await scopeFor(workspaceId, user?._id ?? null, key)
  if (
    !workspace ||
    (!scope.note(source).read &&
      !(
        context &&
        source.shareSlug === context &&
        source.readPermission === "link"
      ))
  )
    return denied
  const title = typeof request?.title === "string" ? request.title.trim() : ""
  if (request && (!title || title.length > 200 || /[\r\n]/.test(title)))
    return denied
  const target = typeof request?.id === "string" ? oid(request.id) : null
  if (request?.id && !target) return denied
  const documents = await collection
    .find(
      { workspaceId, deletedAt: null, ...(target ? { _id: target } : {}) },
      {
        projection: {
          content: 0,
          yjsState: 0,
          documentData: 0,
          documentSearch: 0,
        },
      },
    )
    .toArray()
  const items: Choice[] = []
  const local: Choice[] = []
  let hidden = false
  for (const n of documents) {
    const access = scope.note(n)
    if (!access.read) {
      if (n.title.toLowerCase() === title.toLowerCase()) hidden = true
      continue
    }
    const record = await summarizeDocument(
      toNote(n, false),
      user ? { id: String(user._id) } : null,
    )
    if (
      request &&
      !target &&
      record.title.trim().toLowerCase() !== title.toLowerCase()
    )
      continue
    const id = String(n._id)
    const path = scope
      .chain(n.folderId)
      .filter((f) => scope.folder(f._id).read)
      .reverse()
      .map((f) => f.name)
      .join(" / ")
    const href =
      access.workspace && (access.workspaceWrite || !access.write)
        ? `/w/${workspace.slug}/note/${id}`
        : itemPath(key, "note", id)
    const item = {
      id,
      title: record.title,
      path: path || workspace.name,
      type: n.documentType ?? "Note",
      href,
    }
    items.push(item)
    if (String(n.folderId) === String(folderId)) local.push(item)
  }
  if (!request) return { items }
  const matches = local.length ? local : items
  if (matches.length === 1) return { href: matches[0].href }
  if (matches.length) return { items: matches }
  if (target || hidden || !scope.folder(folderId).write) return denied
  // Serialize creation across app instances without requiring unique note titles.
  const document = {
    ...newNoteDocument(
      new ObjectId(),
      workspaceId,
      scope.member && user ? user._id : workspace.ownerId,
      folderId,
    ),
    title,
    content: "# " + title + "\n",
  }
  const created = await withDocumentLock(
    "wiki:" + workspaceId + ":" + folderId + ":" + title.toLowerCase(),
    async () =>
      collection.findOneAndUpdate(
        { workspaceId, folderId, title, deletedAt: null },
        { $setOnInsert: document },
        {
          upsert: true,
          returnDocument: "after",
          collation: { locale: "en", strength: 2 },
        },
      ),
  )
  if (!created)
    return { error: "Another reader may be creating this note. Try again." }
  if (!scope.note(created).read) return denied
  return {
    href: scope.member
      ? `/w/${workspace.slug}/note/${created._id}`
      : itemPath(key, "note", String(created._id)),
  }
}
