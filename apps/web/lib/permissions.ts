import type { Access, WorkspaceRole } from "@/lib/types"

const rank: Record<Access, number> = {
  owner: 0,
  workspace: 1,
  link: 2,
}

export const writeFitsRead = (write: Access, read: Access) =>
  rank[write] <= rank[read]

type NoteAccess = {
  createdBy: string
  readPermission: Access
  writePermission: Access
  deletedAt: string | null
}

type MemberAccess = { role: WorkspaceRole } | null

type UserAccess = { id: string } | null

export const canReadNote = (
  user: UserAccess,
  note: NoteAccess,
  membership: MemberAccess,
  allowDeleted = false
) => {
  if (note.deletedAt && !allowDeleted) return false
  if (note.readPermission === "link") return true
  if (!user) return false
  if (note.createdBy === user.id) return true
  if (
    membership &&
    (membership.role === "owner" || membership.role === "admin")
  ) {
    return true
  }
  return note.readPermission === "workspace" && Boolean(membership)
}

export const canWriteNote = (
  user: UserAccess,
  note: NoteAccess,
  membership: MemberAccess
) => {
  if (!user || note.deletedAt) return false
  if (!canReadNote(user, note, membership)) return false
  if (note.createdBy === user.id) return true
  if (
    membership &&
    (membership.role === "owner" || membership.role === "admin")
  ) {
    return true
  }
  if (note.writePermission === "owner") return false
  if (note.writePermission === "workspace") return Boolean(membership)
  return true
}

export const canManageNote = (
  user: UserAccess,
  note: Pick<NoteAccess, "createdBy" | "deletedAt">,
  membership: MemberAccess
) => {
  if (!user || note.deletedAt) return false
  if (note.createdBy === user.id) return true
  return Boolean(
    membership &&
      (membership.role === "owner" || membership.role === "admin")
  )
}
