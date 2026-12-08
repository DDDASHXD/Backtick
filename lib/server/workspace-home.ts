import type { ObjectId } from "mongodb"
import { cookies } from "next/headers"

import { memberships, oid, workspaces } from "@/lib/db"
import { lastWorkspaceCookieName } from "@/lib/workspace-preference"

export const personalWorkspaceSlug = async (userId: ObjectId) => {
  const owned = await (await memberships()).find({ userId, role: "owner" }).toArray()
  const workspace = await (await workspaces()).findOne({
    _id: { $in: owned.map((membership) => membership.workspaceId) },
    kind: "personal",
  })
  return workspace?.slug ?? null
}

export const homeWorkspaceSlug = async (userId: ObjectId) => {
  const preference = (await cookies()).get(lastWorkspaceCookieName(userId.toString()))?.value
  const workspaceId = preference ? oid(preference) : null
  if (workspaceId) {
    const membership = await (await memberships()).findOne({ workspaceId, userId })
    if (membership) {
      const workspace = await (await workspaces()).findOne({ _id: workspaceId })
      if (workspace) return workspace.slug
    }
  }
  return personalWorkspaceSlug(userId)
}
