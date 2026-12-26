import { defaultExperimentals, type Experimentals } from "@/lib/experimentals"
import { Binary, MongoClient, ObjectId, type Collection, type Db } from "mongodb"
import type { InstanceAppearance, ThemeMode } from "@/lib/appearance"
import type { PersonalAppearance } from "@/lib/personal-appearance"
import type { HackmdFolder } from "@/lib/hackmd-import"
import { defaultImageUploadMb, isImageUploadLimit } from "@/lib/image-upload-limit"
import type { FolderGitSync, NoteGitSync } from "@/lib/git-sync-types"
import type { ImageLocation } from "@/lib/server/image-storage"
import type { SavedGithubOAuth } from "@/lib/server/github-config"
import { s3LocationId, type SavedS3Config, type SavedS3Connection } from "@/lib/server/s3-config"

import type {
  Access,
  AppRole,
  FolderRecord,
  NoteDocument,
  NoteRecord,
  PublicationCommentAudience,
  ShareView,
  WorkspaceKind,
  WorkspaceRole,
} from "@/lib/types"

export type IdentityImageDoc = {
  id: ObjectId
  contentType: string
  location: ImageLocation
}

export type UserDoc = {
  _id: ObjectId
  name: string
  email: string
  emailUnverified?: boolean
  passwordHash: string
  role: AppRole
  disabled: boolean
  createdAt: Date
  themeMode?: ThemeMode
  appearance?: Partial<Omit<PersonalAppearance, "theme">>
  appearanceRevision?: number
  avatar?: IdentityImageDoc
}

type InstanceSettingsDoc = {
  _id: "instance"
  registrationAllowed?: boolean
  appearance?: InstanceAppearance
  storage?: SavedS3Config
  storageArchive?: Record<string, SavedS3Connection>
  experimentals?: Partial<Experimentals>
  github?: SavedGithubOAuth
  imageUploadLimitMb?: number
  instanceId?: string
  telemetryAllowed?: boolean
  lastHeartbeatAt?: Date
  /** One-shot: old owner/owner notes opened to workspace members. */
  workspaceMemberNoteAccessAt?: Date
}

export type GithubConnectionDoc = {
  _id: ObjectId
  userId: ObjectId
  githubUserId: number
  login: string
  encryptedAccessToken: string
  encryptedRefreshToken?: string
  tokenExpiresAt?: Date | null
  scopes: string[]
  createdAt: Date
  updatedAt: Date
}

export type SessionDoc = {
  push?: import("@/lib/push").DevicePush
  _id: ObjectId
  userId: ObjectId
  expiresAt: Date
  createdAt: Date
}

export type WorkspaceDoc = {
  pins?: Record<string, string[]>
  _id: ObjectId
  name: string
  slug: string
  ownerId: ObjectId
  kind: WorkspaceKind
  createdAt: Date
  logo?: IdentityImageDoc
  banner?: IdentityImageDoc
}

export type MembershipDoc = {
  sidebarPins?: string[]
  _id: ObjectId
  workspaceId: ObjectId
  userId: ObjectId
  role: WorkspaceRole
  createdAt: Date
}

export type FolderDoc = {
  _id: ObjectId
  workspaceId: ObjectId
  parentId: ObjectId | null
  name: string
  slug: string
  siteSlug: string | null
  siteOffline?: boolean
  siteIndexNoteId: ObjectId | null
  siteTitle?: string
  siteDescription?: string
  siteIndexable?: boolean
  publishedAt: Date | null
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
  hackmdImportId?: ObjectId
  gitSync?: FolderGitSync
}

export type PublicationDoc = {
  status: "draft" | "published"
  description: string
  coverPath: string | null
  topics: string[]
  slug: string | null
  publishedAt: Date | null
  commentsEnabled?: boolean
  title?: string
  indexable?: boolean
  showAuthor?: boolean
  showTopics?: boolean
  commentAudience?: PublicationCommentAudience
}

export type NoteDoc = {
  pendingMentions?: {email:string; id:ObjectId; due:Date}[]
  documentType?: string
  documentData?: unknown
  documentSearch?: string
  _id: ObjectId
  workspaceId: ObjectId
  folderId: ObjectId | null
  quick?: boolean
  title: string
  autoTitle?: boolean
  content: string
  /** Per-note CSS scoped to preview and rich editor surfaces. */
  customCss?: string
  /** Yjs document update; required for collab reconnect without duplicating Markdown. */
  yjsState?: Binary
  tags: string[]
  createdBy: ObjectId
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
  revision: number
  shareSlug: string | null
  shareView: ShareView
  readPermission: Access
  writePermission: Access
  commentsEnabled: boolean
  publication: PublicationDoc | null
  attachmentIds?: ObjectId[]
  hackmdImportId?: ObjectId
  gitSync?: NoteGitSync
}

export type CommentDoc = {
  _id: ObjectId
  noteId: ObjectId
  userId: ObjectId
  body: string
  createdAt: Date
  surface?: "share" | "publication"
}

export type InviteDoc = {
  _id: ObjectId
  email: string
  kind: "instance" | "workspace"
  workspaceId: ObjectId | null
  role: string
  token: string
  invitedBy: ObjectId
  recipientId?: ObjectId | null
  openKey?: string
  claim?: { id: ObjectId; until: Date }
  expiresAt: Date
  acceptedAt: Date | null
  declinedAt?: Date | null
  createdAt: Date
}

export type NotificationDoc = {
  _id: ObjectId
  recipientId: ObjectId
  dedupeKey?: string
  title: string
  body: string
  createdAt: Date
  readAt: Date | null
  event: { type: "invitation"; inviteId: ObjectId } | { type: "reminder" | "mention"; href: string }
}

export type BookmarkDoc = {
  _id: ObjectId
  userId: ObjectId
  noteId: ObjectId
  createdAt: Date
}

export type UploadDoc = {
  _id: ObjectId
  userId: ObjectId
  noteId: ObjectId | null
  draftNoteId?: ObjectId
  contentType: string
  createdAt: Date
  location?: ImageLocation
}

export type ApiTokenScope = "notes:read" | "notes:write"

export type ApiTokenDoc = {
  _id: ObjectId
  userId: ObjectId
  name: string
  tokenHash: string
  prefix: string
  scopes: ApiTokenScope[]
  createdAt: Date
  lastUsedAt: Date | null
  expiresAt: Date | null
  revokedAt: Date | null
}

export type OAuthAuthCodeDoc = {
  workspaceIds: string[]
  _id: ObjectId
  codeHash: string
  userId: ObjectId
  clientId: string
  redirectUri: string
  codeChallenge: string
  scopes: ApiTokenScope[]
  resource: string
  expiresAt: Date
  createdAt: Date
}

export type OAuthRefreshTokenDoc = {
  lastUsedAt?: Date
  workspaceIds: string[]
  _id: ObjectId
  tokenHash: string
  userId: ObjectId
  clientId: string
  scopes: ApiTokenScope[]
  resource: string
  createdAt: Date
  expiresAt: Date
  revokedAt: Date | null
}

export type WebhookEventType =
  | "ping"
  | "note.created"
  | "note.updated"
  | "note.trashed"
  | "note.restored"
  | "folder.created"
  | "folder.updated"
  | "folder.trashed"
  | "folder.restored"

export type WebhookDoc = {
  _id: ObjectId
  workspaceId: ObjectId
  folderId: ObjectId | null
  name: string
  url: string
  secret: string
  active: boolean
  createdBy: ObjectId
  createdAt: Date
  updatedAt: Date
}

export type WebhookDeliveryDoc = {
  _id: ObjectId
  webhookId: ObjectId
  workspaceId: ObjectId
  eventType: WebhookEventType
  payload: Record<string, unknown>
  statusCode: number | null
  success: boolean
  error: string | null
  durationMs: number
  createdAt: Date
}

export type HackmdImportDoc = {
  _id: ObjectId
  workspaceId: ObjectId
  userId: ObjectId
  sourceId: string
  sourceKey: string
  sourceAccountId: string
  sourceName: string
  memberRead: boolean
  folders: HackmdFolder[]
  notes: { id: string; folderId?: string | null }[]
  processedFolders: number
  processedNotes: number
  addedFolders: number
  addedNotes: number
  unavailable: number
  active: boolean
  lease?: { id: ObjectId; expiresAt: Date }
  createdAt: Date
  expiresAt?: Date
}

const globalForMongo = globalThis as unknown as {
  mongo?: MongoClient
  mongoIndexes?: Promise<void>
  userCountCache?: { at: number; count: number }
}

const uri = () =>
  process.env.MONGODB_URI ??
  "mongodb://whackmd:whackmd@127.0.0.1:27017/whackmd?authSource=admin"

export const getClient = () => {
  if (!globalForMongo.mongo) {
    globalForMongo.mongo = new MongoClient(uri())
  }
  return globalForMongo.mongo
}

export const getDb = async () => {
  const database = getClient().db()
  if (!globalForMongo.mongoIndexes) {
    globalForMongo.mongoIndexes = ensureIndexes(database)
  }
  await globalForMongo.mongoIndexes
  return database
}

const ensureIndexes = async (database: Db) => {
  await Promise.all([
    database.collection("item-grants").createIndex({ recipient: 1, workspaceId: 1 }),
    database.collection("item-grants").createIndex({ token: 1 }, { sparse: true, unique: true }),
    database.collection("item-grants").createIndex({ target: 1 }),
    database.collection("users").createIndex({ email: 1 }, { unique: true }),
    database.collection("sessions").createIndex({ "push.endpoint": 1 }, { sparse: true, unique: true }),
    database.collection("sessions").createIndex({ expiresAt: 1 }),
    database.collection("workspaces").createIndex({ slug: 1 }, { unique: true }),
    database
      .collection("memberships")
      .createIndex({ workspaceId: 1, userId: 1 }, { unique: true }),
    database.collection("folders").createIndex({ workspaceId: 1, parentId: 1 }),
    database.collection("folders").createIndex(
      { siteSlug: 1 },
      {
        unique: true,
        partialFilterExpression: { siteSlug: { $type: "string" } },
      }
    ),
    database.collection("notes").createIndex({"pendingMentions.due":1},{sparse:true}),
    database.collection("notes").createIndex({ workspaceId: 1, folderId: 1 }),
    database.collection("hackmd-imports").createIndex({ workspaceId: 1, userId: 1, active: 1 }),
    database.collection("hackmd-imports").createIndex(
      { workspaceId: 1, sourceKey: 1 },
      { unique: true, partialFilterExpression: { active: true } }
    ),
    database.collection("hackmd-imports").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection("notes").createIndex(
      { shareSlug: 1 },
      {
        unique: true,
        partialFilterExpression: { shareSlug: { $type: "string" } },
      }
    ),
    database.collection("comments").createIndex({ noteId: 1, createdAt: 1 }),
    database.collection("annotations").createIndex({ noteId: 1, _id: 1 }),
    database.collection("invites").createIndex({ token: 1 }, { unique: true }),
    database.collection("invites").createIndex({ email: 1, acceptedAt: 1 }),
    database.collection("invites").createIndex({ openKey: 1 }, { sparse: true, unique: true }),
    database.collection("invites").createIndex({ workspaceId: 1, createdAt: -1 }),
    database.collection("notifications").createIndex({ recipientId: 1, _id: -1 }),
    database.collection("notifications").createIndex({ recipientId: 1, readAt: 1 }),
    database.collection("notifications").createIndex({ dedupeKey: 1 }, { sparse: true, unique: true }),
    database
      .collection("bookmarks")
      .createIndex({ userId: 1, noteId: 1 }, { unique: true }),
    database.collection("api_tokens").createIndex({ tokenHash: 1 }, { unique: true }),
    database.collection("api_tokens").createIndex({ userId: 1, revokedAt: 1, createdAt: -1 }),
    database.collection("oauth_auth_codes").createIndex({ codeHash: 1 }, { unique: true }),
    database.collection("oauth_auth_codes").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection("oauth_refresh_tokens").createIndex({ userId: 1, revokedAt: 1, createdAt: -1 }),
    database.collection("oauth_refresh_tokens").createIndex({ tokenHash: 1 }, { unique: true }),
    database.collection("oauth_refresh_tokens").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection("webhooks").createIndex({ workspaceId: 1, createdAt: -1 }),
    database.collection("webhook_deliveries").createIndex({ webhookId: 1, createdAt: -1 }),
    database.collection("webhook_deliveries").createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 60 * 60 * 24 * 30 },
    ),
    database
      .collection("github_connections")
      .createIndex({ userId: 1 }, { unique: true }),
    database.collection("github_connections").createIndex({ githubUserId: 1 }),
  ])
  await migrateWorkspaceMemberNoteAccess(database)
}

/** Old creates defaulted to note-manager only; open those to every workspace member once. */
const migrateWorkspaceMemberNoteAccess = async (database: Db) => {
  const settings = database.collection<InstanceSettingsDoc>("settings")
  const marked = await settings.findOne(
    { _id: "instance", workspaceMemberNoteAccessAt: { $exists: true } },
    { projection: { _id: 1 } },
  )
  if (marked) return

  await database.collection("notes").updateMany(
    { readPermission: "owner", writePermission: "owner" },
    { $set: { readPermission: "workspace", writePermission: "workspace" } },
  )
  await settings.updateOne(
    { _id: "instance" },
    { $set: { workspaceMemberNoteAccessAt: new Date() } },
    { upsert: true },
  )
}

export const users = async () =>
  (await getDb()).collection<UserDoc>("users")

const instanceSettings = async () =>
  (await getDb()).collection<InstanceSettingsDoc>("settings")

export const isRegistrationAllowed = async () =>
  (await (await instanceSettings()).findOne({ _id: "instance" }))?.registrationAllowed === true

export const readInstanceAppearance = async () =>
  (await (await instanceSettings()).findOne({ _id: "instance" }, { projection: { appearance: 1 } }))?.appearance

export const readInstanceStorage = async () =>
  (await (await instanceSettings()).findOne({ _id: "instance" }, { projection: { storage: 1 } }))?.storage

export const readExperimentals = async (): Promise<Experimentals> => {
  const settings = await (await instanceSettings()).findOne(
    { _id: "instance" },
    { projection: { experimentals: 1 } },
  )
  return { ...defaultExperimentals, ...settings?.experimentals }
}

export const writeExperimental = async (feature: keyof Experimentals, enabled: boolean) => {
  await (await instanceSettings()).updateOne(
    { _id: "instance" },
    { $set: { [`experimentals.${feature}`]: enabled } },
    { upsert: true },
  )
}

export const readInstanceGithub = async () =>
  (await (await instanceSettings()).findOne({ _id: "instance" }, { projection: { github: 1 } }))?.github

export const writeInstanceGithub = async (github: SavedGithubOAuth, previous?: SavedGithubOAuth) => {
  const result = await (await instanceSettings()).updateOne(
    { _id: "instance", "github.revision": previous?.revision ?? { $exists: false } },
    { $set: { github } },
    { upsert: !previous },
  )
  return Boolean(result.matchedCount || result.upsertedCount)
}

export const removeInstanceGithub = async (previous: SavedGithubOAuth) => {
  const result = await (await instanceSettings()).updateOne(
    { _id: "instance", "github.revision": previous.revision },
    { $unset: { github: "" } },
  )
  return Boolean(result.matchedCount)
}

export const readInstanceStorageForDestination = async (destination: string) => {
  if (!/^[a-f0-9]{64}$/.test(destination)) return undefined

  const settings = await (await instanceSettings()).findOne(
    { _id: "instance" },
    { projection: { storage: 1, [`storageArchive.${destination}`]: 1 } },
  )
  const saved = settings?.storage
  return saved && s3LocationId(saved) === destination
    ? saved
    : settings?.storageArchive?.[destination]
}

export const readImageUploadLimit = async () => {
  const settings = await (await instanceSettings()).findOne({ _id: "instance" }, { projection: { imageUploadLimitMb: 1 } })
  return isImageUploadLimit(settings?.imageUploadLimitMb) ? settings.imageUploadLimitMb : defaultImageUploadMb
}

export const writeImageUploadLimit = async (imageUploadLimitMb: number) => {
  await (await instanceSettings()).updateOne(
    { _id: "instance" },
    { $set: { imageUploadLimitMb } },
    { upsert: true },
  )
}

export const writeInstanceStorage = async (storage: SavedS3Config, previous?: SavedS3Config) => {
  const result = await (await instanceSettings()).updateOne(
    { _id: "instance", "storage.revision": previous?.revision ?? { $exists: false } },
    { $set: { storage }, $unset: { [`storageArchive.${s3LocationId(storage)}`]: "" } },
    { upsert: !previous },
  )
  return Boolean(result.matchedCount || result.upsertedCount)
}

export const removeInstanceStorage = async (previous: SavedS3Config) => {
  const { bucket, region, endpoint, pathStyle, encryptedCredentials } = previous
  const connection = { bucket, region, endpoint, pathStyle, encryptedCredentials }
  // Keep reads working, including uploads that selected this destination before removal.
  const result = await (await instanceSettings()).updateOne(
    { _id: "instance", "storage.revision": previous.revision },
    {
      $unset: { storage: "" },
      $set: { [`storageArchive.${s3LocationId(connection)}`]: connection },
    },
  )
  return Boolean(result.matchedCount)
}

export const writeInstanceAppearance = async (appearance: InstanceAppearance) => {
  await (await instanceSettings()).updateOne(
    { _id: "instance" },
    { $set: { appearance } },
    { upsert: true },
  )
}

export const writeRegistrationAllowed = async (registrationAllowed: boolean) => {
  await (await instanceSettings()).updateOne(
    { _id: "instance" },
    { $set: { registrationAllowed } },
    { upsert: true }
  )
}

export const readInstanceStatsState = async () => {
  const settings = await (await instanceSettings()).findOne(
    { _id: "instance" },
    { projection: { instanceId: 1, telemetryAllowed: 1, lastHeartbeatAt: 1 } },
  )
  return {
    instanceId: settings?.instanceId,
    telemetryAllowed: settings?.telemetryAllowed,
    lastHeartbeatAt: settings?.lastHeartbeatAt,
  }
}

export const ensureInstanceId = async (createId: () => string) => {
  const instanceId = createId()
  const settings = await (await instanceSettings()).findOneAndUpdate(
    { _id: "instance" },
    [{ $set: { instanceId: { $ifNull: ["$instanceId", instanceId] } } }],
    { upsert: true, returnDocument: "after" },
  )
  return settings?.instanceId || instanceId
}

export const writeTelemetryAllowed = async (telemetryAllowed: boolean) => {
  await (await instanceSettings()).updateOne(
    { _id: "instance" },
    { $set: { telemetryAllowed } },
    { upsert: true },
  )
}

export const writeInstanceHeartbeatAt = async (lastHeartbeatAt: Date) => {
  await (await instanceSettings()).updateOne(
    { _id: "instance" },
    { $set: { lastHeartbeatAt } },
    { upsert: true },
  )
}

export const sessions = async () =>
  (await getDb()).collection<SessionDoc>("sessions")

export const workspaces = async () =>
  (await getDb()).collection<WorkspaceDoc>("workspaces")

export const memberships = async () =>
  (await getDb()).collection<MembershipDoc>("memberships")

export const folders = async () =>
  (await getDb()).collection<FolderDoc>("folders")

export const notes = async () => (await getDb()).collection<NoteDoc>("notes")

export const hackmdImports = async () => (await getDb()).collection<HackmdImportDoc>("hackmd-imports")

export const comments = async () =>
  (await getDb()).collection<CommentDoc>("comments")

export const invites = async () =>
  (await getDb()).collection<InviteDoc>("invites")

export const openInvites = (now = new Date()) => ({
  acceptedAt: null,
  declinedAt: null,
  expiresAt: { $gt: now },
})

export const notifications = async () =>
  (await getDb()).collection<NotificationDoc>("notifications")

export const bookmarks = async () =>
  (await getDb()).collection<BookmarkDoc>("bookmarks")

export const uploads = async () =>
  (await getDb()).collection<UploadDoc>("uploads")

export const apiTokens = async () =>
  (await getDb()).collection<ApiTokenDoc>("api_tokens")

export const oauthAuthCodes = async () =>
  (await getDb()).collection<OAuthAuthCodeDoc>("oauth_auth_codes")

export const oauthRefreshTokens = async () =>
  (await getDb()).collection<OAuthRefreshTokenDoc>("oauth_refresh_tokens")

export const webhooks = async () =>
  (await getDb()).collection<WebhookDoc>("webhooks")

export const webhookDeliveries = async () =>
  (await getDb()).collection<WebhookDeliveryDoc>("webhook_deliveries")

export const githubConnections = async () =>
  (await getDb()).collection<GithubConnectionDoc>("github_connections")

export const countUsers = async () => {
  const cache = globalForMongo.userCountCache
  if (cache && Date.now() - cache.at < 5000) return cache.count
  const count = await (await users()).countDocuments()
  globalForMongo.userCountCache = { at: Date.now(), count }
  return count
}

export const invalidateUserCount = () => {
  globalForMongo.userCountCache = undefined
}

export const oid = (id: string) =>
  ObjectId.isValid(id) ? new ObjectId(id) : null

export const idString = (id: ObjectId | null | undefined) =>
  id ? id.toString() : null

const iso = (date: Date | null | undefined) => (date ? date.toISOString() : null)

export const toFolder = (folder: FolderDoc): FolderRecord => ({
  id: folder._id.toString(),
  workspaceId: folder.workspaceId.toString(),
  parentId: idString(folder.parentId),
  name: folder.name,
  slug: folder.slug,
  siteSlug: folder.siteSlug,
  siteOffline: folder.siteOffline === true,
  siteIndexNoteId: idString(folder.siteIndexNoteId),
  siteTitle: folder.siteTitle ?? "",
  siteDescription: folder.siteDescription ?? "",
  siteIndexable: folder.siteIndexable !== false,
  publishedAt: iso(folder.publishedAt),
  createdAt: folder.createdAt.toISOString(),
  updatedAt: folder.updatedAt.toISOString(),
  deletedAt: iso(folder.deletedAt),
  gitSync: folder.gitSync
    ? {
        ...folder.gitSync,
        lastSyncedAt: folder.gitSync.lastSyncedAt ?? null,
        lastCommitSha: folder.gitSync.lastCommitSha ?? null,
        lastError: folder.gitSync.lastError ?? null,
      }
    : undefined,
})

export const publicationPreferences = (publication: PublicationDoc | null) => ({
  publicationTitle: publication?.title ?? "",
  publicationIndexable: publication?.indexable ?? true,
  publicationShowAuthor: publication?.showAuthor ?? true,
  publicationShowTopics: publication?.showTopics ?? true,
  publicationCommentAudience: publication?.commentAudience ?? "signed-in",
})

type StoredNoteRecord = NoteRecord & ReturnType<typeof publicationPreferences>

export function toNote(note: NoteDoc, withContent: true): StoredNoteRecord & NoteDocument
export function toNote(note: NoteDoc, withContent: false): StoredNoteRecord
export function toNote(note: NoteDoc, withContent: boolean): StoredNoteRecord | (StoredNoteRecord & NoteDocument)
export function toNote(note: NoteDoc, withContent: boolean): StoredNoteRecord | (StoredNoteRecord & NoteDocument) {
  const record: StoredNoteRecord = {
    ...(note.documentType ? {documentType:note.documentType} : {}),
    id: note._id.toString(),
    workspaceId: note.workspaceId.toString(),
    folderId: idString(note.folderId),
    quick: note.quick === true,
    title: note.title,
    tags: note.tags ?? [],
    createdBy: note.createdBy.toString(),
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    deletedAt: iso(note.deletedAt),
    revision: note.revision,
    shareSlug: note.shareSlug,
    shareView: note.shareView,
    readPermission: note.readPermission,
    writePermission: note.writePermission,
    commentsEnabled: note.commentsEnabled,
    publicationCommentsEnabled: note.publication?.commentsEnabled === true,
    published: note.publication?.status === "published",
    publicationSlug: note.publication?.slug ?? null,
    publicationDescription: note.publication?.description ?? "",
    publicationCover: note.publication?.coverPath ?? null,
    publicationTopics: note.publication?.topics ?? [],
    ...publicationPreferences(note.publication),
    publishedAt: iso(note.publication?.publishedAt ?? null),
    customCss: note.customCss ?? "",
    gitSync: note.gitSync
      ? {
          ...note.gitSync,
          remoteSha: note.gitSync.remoteSha ?? null,
          lastSyncedAt: note.gitSync.lastSyncedAt ?? null,
          lastError: note.gitSync.lastError ?? null,
          conflict: note.gitSync.conflict ?? null,
        }
      : undefined,
  }
  if (!withContent) return record
  return { ...record, ...(note.documentType ? {documentData:note.documentData} : {}), content: note.content, autoTitle: note.autoTitle === true }
}

export type Collections = {
  users: Collection<UserDoc>
}
