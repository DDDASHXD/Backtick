export type AppRole = "admin" | "member"

export type WorkspaceRole = "owner" | "admin" | "member"

export type WorkspaceKind = "personal" | "team"

export type Access = "owner" | "workspace" | "link"

export type ShareView = "edit" | "view" | "book" | "slide"

export type ViewMode = ShareView | "split" | "editor" | "preview"

export type PublicUser = {
  id: string
  name: string
  email: string
  role: AppRole
}

export type WorkspaceSummary = {
  id: string
  name: string
  slug: string
  kind: WorkspaceKind
  role: WorkspaceRole
  shared: boolean
}

export type FolderRecord = {
  id: string
  workspaceId: string
  parentId: string | null
  name: string
  slug: string
  siteSlug: string | null
  siteIndexNoteId: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export type NoteRecord = {
  id: string
  workspaceId: string
  folderId: string | null
  quick: boolean
  title: string
  tags: string[]
  createdBy: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  revision: number
  shareSlug: string | null
  shareView: ShareView
  readPermission: Access
  writePermission: Access
  commentsEnabled: boolean
  published: boolean
  publicationSlug: string | null
  publicationDescription: string
  publicationCover: string | null
  publicationTopics: string[]
  publishedAt: string | null
}

export type NoteDocument = NoteRecord & {
  content: string
  autoTitle: boolean
}

export type CommentRecord = {
  id: string
  body: string
  createdAt: string
  authorName: string
}

export type MemberRecord = {
  id: string
  name: string
  email: string
  role: WorkspaceRole
}

export type InviteRecord = {
  id: string
  email: string
  role: string
  link: string
  expiresAt: string
  inApp: boolean
}

export type NotificationRecord = {
  id: string
  title: string
  body: string
  createdAt: string
  readAt: string | null
  event: {
    type: "invitation"
    status: "pending" | "accepted" | "declined" | "expired" | "unavailable"
    href: string | null
  }
}

export type ShellTree = {
  folders: FolderRecord[]
  notes: NoteRecord[]
  bookmarks: string[]
}

export type ShellData = {
  user: PublicUser
  workspaces: WorkspaceSummary[]
  trees: Record<string, ShellTree>
  personalSlug: string
}
