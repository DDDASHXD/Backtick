import type { FolderGitSync, NoteGitSync } from "@/lib/git-sync-types"

export type AppRole = "admin" | "member"

export type WorkspaceRole = "owner" | "admin" | "member"

export type WorkspaceKind = "personal" | "team"

export type Access = "owner" | "workspace" | "link"

export type ShareView = "edit" | "view" | "book" | "slide"

export type PublicationCommentAudience = "signed-in" | "workspace" | "managers"

export type PublicUser = {
  id: string
  name: string
  email: string
  role: AppRole
  avatarUrl?: string
}

export type WorkspaceSummary = {
  id: string
  name: string
  slug: string
  kind: WorkspaceKind
  role: WorkspaceRole
  shared: boolean
  logoUrl?: string
  bannerUrl?: string
}

export type FolderRecord = {
  id: string
  workspaceId: string
  parentId: string | null
  name: string
  slug: string
  siteSlug: string | null
  siteOffline?: boolean
  siteIndexNoteId: string | null
  siteTitle?: string
  siteDescription?: string
  siteIndexable?: boolean
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  gitSync?: FolderGitSync
}

export type NoteRecord = {
  documentType?: string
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
  publicationCommentsEnabled: boolean
  published: boolean
  publicationSlug: string | null
  publicationDescription: string
  publicationCover: string | null
  publicationTopics: string[]
  publicationTitle?: string
  publicationIndexable?: boolean
  publicationShowAuthor?: boolean
  publicationShowTopics?: boolean
  publicationCommentAudience?: PublicationCommentAudience
  publishedAt: string | null
  customCss?: string
  gitSync?: NoteGitSync
}

export type NoteDocument = NoteRecord & {
  documentData?: unknown
  content: string
  autoTitle: boolean
}

export type CommentRecord = {
  id: string
  body: string
  createdAt: string
  authorName: string
  canRemove: boolean
}

export type CommentContext = {
  surface: "share" | "publication"
  address: string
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
  event: { type: "reminder" | "mention"; href: string; status: "reminder" | "mention" } | {
    type: "invitation"
    status: "pending" | "accepted" | "declined" | "expired" | "unavailable"
    href: string | null
  }
}

export type ShellTree = {
  pins?: Record<string, string[]>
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
