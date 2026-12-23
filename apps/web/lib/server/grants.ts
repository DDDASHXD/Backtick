import { type ObjectId } from "mongodb"
import {
  folders,
  getDb,
  memberships,
  notes,
  oid,
  type FolderDoc,
  type NoteDoc,
} from "@/lib/db"
import { sharedItemPath } from "@/lib/paths"
import { canReadNote, canWriteNote } from "@/lib/permissions"

export type Kind = "folder" | "note"
export type Grant = {
  _id: string
  workspaceId: ObjectId
  kind: Kind
  target: ObjectId
  recipient: ObjectId | null
  token?: string
  write: boolean
}
export const grants = async () =>
  (await getDb()).collection<Grant>("item-grants")
export const grantContext = (key = "direct") => "grant:" + key
export const isGrant = (context?: string | null): context is string =>
  typeof context === "string" && /^grant:(direct|[a-f0-9]{48})$/.test(context)
export const itemPath = (context: string, kind: Kind, id: string) =>
  sharedItemPath(kind, id, context === "grant:direct" ? "direct" : context.slice(6))

// Compute inheritance from the live tree. Never materialize descendant grants:
// moving a note out must remove its inherited permissions immediately.
export async function scopeFor(
  workspaceId: ObjectId,
  userId: ObjectId | null,
  context: string,
  ancestors?: FolderDoc[],
) {
  const key = isGrant(context) ? context.slice(6) : "direct"
  const [member, tree, items] = await Promise.all([
    userId ? (await memberships()).findOne({ workspaceId, userId }) : null,
    ancestors ??
      (await folders())
        .find(
          { workspaceId, deletedAt: null },
          { projection: { name: 1, parentId: 1 } },
        )
        .toArray(),
    (await grants())
      .find({
        workspaceId,
        $or: [...(userId ? [{ recipient: userId }] : []), { token: key }],
      })
      .toArray(),
  ])
  const byId = new Map(tree.map((f) => [String(f._id), f]))
  const rights = new Map<string, boolean>()
  for (const g of items) {
    const k = g.kind + g.target
    rights.set(k, g.write || !!rights.get(k))
  }
  function chain(parent: ObjectId | null) {
    const result: FolderDoc[] = []
    let current = parent
    while (current && result.length < tree.length) {
      const f = byId.get(String(current))
      if (!f) break
      result.push(f)
      current = f.parentId
    }
    return result
  }
  function folder(parent: ObjectId | null) {
    const ancestors = chain(parent)
    return {
      read: !!member || ancestors.some((f) => rights.has("folder" + f._id)),
      write: !!member || ancestors.some((f) => rights.get("folder" + f._id)),
    }
  }
  function note(n: NoteDoc) {
    const inherited = chain(n.folderId)
    const viewer = userId ? { id: String(userId) } : null
    const record = {
      createdBy: String(n.createdBy),
      readPermission: n.readPermission,
      writePermission: n.writePermission,
      deletedAt: null,
    }
    const workspace = !!member && canReadNote(viewer, record, member)
    const workspaceWrite = workspace && canWriteNote(viewer, record, member)
    return {
      workspace,
      workspaceWrite,
      read:
        workspace ||
        rights.has("note" + n._id) ||
        inherited.some((f) => rights.has("folder" + f._id)),
      write:
        workspaceWrite ||
        !!rights.get("note" + n._id) ||
        inherited.some((f) => rights.get("folder" + f._id)),
    }
  }
  return { folder, note, chain, tree, member, items }
}

// Resolve current inheritance without loading Markdown, Yjs state or unrelated folders.
export async function noteAccessTree(_id: ObjectId) {
  const [note] = await (
    await notes()
  )
    .aggregate<NoteDoc & { parents: FolderDoc[] }>([
      { $match: { _id, deletedAt: null } },
      {
        $project: {
          workspaceId: 1,
          folderId: 1,
          createdBy: 1,
          readPermission: 1,
          writePermission: 1,
        },
      },
      {
        $graphLookup: {
          from: "folders",
          startWith: "$folderId",
          connectFromField: "parentId",
          connectToField: "_id",
          as: "parents",
          restrictSearchWithMatch: { deletedAt: null },
        },
      },
    ])
    .toArray()
  if (!note) return null
  const parents = note.parents.filter((parent) =>
    parent.workspaceId.equals(note.workspaceId),
  )
  return { note, parents }
}

// Revalidate live sessions without loading Markdown, Yjs state or unrelated folders.
export async function liveAccess(
  id: string,
  userId: ObjectId | null,
  context: string,
) {
  const _id = oid(id)
  if (!_id || !isGrant(context)) return null
  const tree = await noteAccessTree(_id)
  if (!tree) return null
  const { note, parents } = tree
  const scope = await scopeFor(note.workspaceId, userId, context, parents)
  const access = scope.note(note)
  return access.read ? access : null
}

export async function grantNote(
  id: string,
  userId: ObjectId | null,
  context: string,
) {
  const _id = oid(id)
  if (!_id || !isGrant(context)) return null
  const note = await (await notes()).findOne({ _id, deletedAt: null })
  if (!note) return null
  const scope = await scopeFor(note.workspaceId, userId, context)
  const access = scope.note(note)
  return access.read ? { note, scope, ...access } : null
}
