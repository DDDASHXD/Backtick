"use server"

import { refresh } from "next/cache"
import { folders, memberships, notes, oid, workspaces } from "@/lib/db"
import { canReadNote } from "@/lib/permissions"
import { changePins, type PinChange } from "@/lib/pins"
import { membershipFor, workspaceBySlug } from "@/lib/server/queries"
import { getCurrentUser } from "@/lib/server/session"

export async function updatePins(slug: string, change: PinChange) {
  const user = await getCurrentUser()
  if (!user || typeof slug !== "string") return false
  const workspace = await workspaceBySlug(slug)
  if (!workspace) return false
  const workspaceId = workspace._id
  const member = await membershipFor(user._id, workspaceId)
  if (!member) return false

  const { scope, id, action, target } = change
  const sidebar = scope === "sidebar"
  const liveFolder = async (key: string) => {
    const _id = oid(key)
    return (
      !!_id &&
      _id.toHexString() === key &&
      !!(await (await folders()).findOne({ _id, workspaceId, deletedAt: null }))
    )
  }
  if (typeof scope !== "string" || (!sidebar && scope !== "home" && !(await liveFolder(scope))))
    return false

  const valid = async (key: string) => {
    if (typeof key !== "string") return false
    if (sidebar && key.startsWith("folder:")) return liveFolder(key.slice(7))
    const _id = oid(key)
    if (!_id || _id.toHexString() !== key) return false
    const note = await (
      await notes()
    ).findOne(
      { _id, workspaceId, deletedAt: null },
      { projection: { folderId: 1, createdBy: 1, readPermission: 1, writePermission: 1 } },
    )
    if (!note || (!sidebar && scope !== "home" && note.folderId?.toString() !== scope)) return false
    return canReadNote(
      { id: user._id.toString() },
      { ...note, createdBy: note.createdBy.toString(), deletedAt: null },
      member,
    )
  }
  if (!["add", "remove", "move"].includes(action) || !(await valid(id))) return false
  if (action === "move" && (!target || !(await valid(target)))) return false

  const collection = sidebar ? await memberships() : await workspaces()
  const filter = sidebar ? { workspaceId, userId: user._id } : { _id: workspaceId }
  const field = sidebar ? "sidebarPins" : `pins.${scope}`
  // Apply the operation to the complete list, including pins hidden by read permissions.
  for (let attempt = 0; attempt < 3; attempt++) {
    const doc = await collection.findOne(filter, {
      projection: { [field]: 1, ...(sidebar ? { userId: 1 } : {}) },
    })
    if (!doc) break
    const previous = "userId" in doc ? doc.sidebarPins : doc.pins?.[scope]
    const result = await collection.updateOne(
      { ...filter, [field]: previous ?? { $exists: false } },
      { $set: { [field]: changePins(previous ?? [], change) } },
    )
    if (result.matchedCount) {
      refresh()
      return true
    }
  }
  return false
}
