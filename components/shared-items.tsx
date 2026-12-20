import type { ObjectId } from "mongodb"
import { notFound } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { File01Icon, Folder01Icon } from "@hugeicons/core-free-icons"
import {
  folders,
  notes,
  oid,
  readImageUploadLimit,
  toNote,
  workspaces as spaces,
} from "@/lib/db"
import { getRenderUser } from "@/lib/server/session"
import {
  grantContext,
  grantNote,
  itemPath,
  scopeFor,
  type Kind,
} from "@/lib/server/grants"
import {
  renderPublic,
  resolveDocument,
  summarizeDocument,
} from "@/lib/plugins/documents"
import { uploadOrigin } from "@/lib/cookie"
import { AccessCheck, SharedCreate } from "./shared-controls"
import { StandaloneHost } from "./standalone-host"
import { NoteEditor } from "./note-editor"
import { MarkdownView } from "./markdown-view"
import { DocumentSurface } from "./document-surface"

type Card = {
  kind: Kind
  id: string
  title: string
  tags: string[]
  workspace: string
  write: boolean
  type?: string
}
export async function SharedItems({
  workspaces,
  context,
  userId,
  parent,
}: {
  workspaces: ObjectId[]
  context: string
  userId: ObjectId | null
  parent?: ObjectId
}) {
  const cards: Card[] = []
  let heading = "Shared with you"
  let back: string | null = null
  let writable = false
  for (const workspaceId of workspaces) {
    const workspace = await (await spaces()).findOne({ _id: workspaceId })
    if (!workspace) continue
    const scope = await scopeFor(workspaceId, userId, context)
    const direct = new Set(scope.items.map((g) => g.kind + g.target))
    if (parent) {
      const folder = scope.tree.find((f) => f._id.equals(parent))
      const access = scope.folder(parent)
      if (!folder || !access.read) notFound()
      heading = folder.name
      writable = access.write
      back =
        folder.parentId && scope.folder(folder.parentId).read
          ? itemPath(context, "folder", String(folder.parentId))
          : context === "grant:direct"
            ? "/shared"
            : null
    }
    const children = scope.tree.filter((f) =>
      parent ? f.parentId?.equals(parent) : direct.has("folder" + f._id),
    )
    const childTags = new Map(
      children.map((f) => [String(f._id), new Set<string>()]),
    )
    const docs = await (
      await notes()
    )
      .find(
        { workspaceId, deletedAt: null },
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
    for (const n of docs) {
      const access = scope.note(n)
      if (!access.read) continue
      for (const ancestor of scope.chain(n.folderId)) {
        const tags = childTags.get(String(ancestor._id))
        if (tags) for (const tag of n.tags ?? []) tags.add(tag)
      }
      if (parent ? !n.folderId?.equals(parent) : !direct.has("note" + n._id))
        continue
      const record = await summarizeDocument(
        toNote(n, false),
        userId ? { id: String(userId) } : null,
      )
      cards.push({
        kind: "note",
        id: record.id,
        title: record.title,
        tags: record.tags,
        workspace: workspace.name,
        write: access.write,
        type: record.documentType,
      })
    }
    for (const f of children)
      cards.push({
        kind: "folder",
        id: String(f._id),
        title: f.name,
        tags: [...childTags.get(String(f._id))!],
        workspace: workspace.name,
        write: scope.folder(f._id).write,
      })
  }
  cards.sort((a, b) => a.title.localeCompare(b.title))
  return (
    <main className="workspace-page">
      <div className="workspace-page-inner grid gap-8">
        {parent && (
          <AccessCheck
            id={String(parent)}
            context={context}
            kind="folder"
            write={writable}
          />
        )}
        {back && (
          <a
            className="text-sm text-muted-foreground hover:underline"
            href={back}
          >
            ← {back === "/shared" ? "Shared with you" : "Parent folder"}
          </a>
        )}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="workspace-title wrap-anywhere">{heading}</h1>
          {parent && writable && (
            <SharedCreate id={String(parent)} context={context} />
          )}
        </header>
        {(["folder", "note"] as const).map((kind) => {
          const group = cards.filter((c) => c.kind === kind)
          return group.length ? (
            <section className="grid gap-3" key={kind}>
              <h2 className="text-sm font-medium">
                {kind === "folder" ? "Folders" : "Notes"}{" "}
                <span className="text-muted-foreground">{group.length}</span>
              </h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3">
                {group.map((c) => (
                  <a
                    key={c.id}
                    href={itemPath(context, c.kind, c.id)}
                    className="grid content-start gap-3 rounded-2xl bg-workspace-tile/65 p-4 hover:bg-workspace-tile focus-visible:ring-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <HugeiconsIcon
                        className="size-5 shrink-0"
                        icon={kind === "folder" ? Folder01Icon : File01Icon}
                      />
                      <span className="truncate text-sm font-medium">
                        {c.title}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {c.workspace} · {c.write ? "Can edit" : "Can read"}
                      {c.type ? " · " + c.type : ""}
                    </div>
                    <div className="flex flex-wrap gap-1 text-xs text-muted-foreground">
                      {c.tags.length
                        ? c.tags.map((t) => (
                            <span
                              className="rounded-full bg-background/70 px-2 py-1"
                              key={t}
                            >
                              #{t}
                            </span>
                          ))
                        : "No tags"}
                    </div>
                  </a>
                ))}
              </div>
            </section>
          ) : null
        })}
        {!cards.length && (
          <p className="text-sm text-muted-foreground">
            {parent
              ? "This folder is empty."
              : "Notes and folders shared directly with your account will appear here."}
          </p>
        )}
      </div>
    </main>
  )
}

export async function SharedItem({
  kind,
  id,
  accessKey,
}: {
  kind: string
  id: string
  accessKey: string
}) {
  const user = await getRenderUser()
  const userId = user?._id ?? null
  const context = grantContext(accessKey)
  const _id = oid(id)
  if (!_id) notFound()
  if (kind === "folder") {
    const folder = await (await folders()).findOne({ _id, deletedAt: null })
    if (!folder) notFound()
    return (
      <SharedItems
        parent={_id}
        context={context}
        userId={userId}
        workspaces={[folder.workspaceId]}
      />
    )
  }
  if (kind !== "note") notFound()
  const grant = await grantNote(id, userId, context)
  if (!grant) notFound()
  const actor = userId ? { id: String(userId) } : null
  const n = await resolveDocument(toNote(grant.note, true), actor)
  const parent = grant.note.folderId
  const back =
    parent && grant.scope.folder(parent).read
      ? itemPath(context, "folder", String(parent))
      : accessKey === "direct"
        ? "/shared"
        : null
  const assetQuery = "share=" + encodeURIComponent(context + "/" + id)
  return (
    <StandaloneHost noteId={id}>
      <div
        className={
          accessKey === "direct"
            ? "flex h-full min-h-0 flex-col overflow-hidden"
            : "flex h-svh min-h-0 flex-col overflow-hidden"
        }
      >
        <AccessCheck
          context={context}
          id={id}
          kind="note"
          write={grant.write}
        />
        <header className="flex items-center gap-3 border-b px-5 py-3 text-sm">
          {back && (
            <a href={back} className="hover:underline">
              ← Back
            </a>
          )}
          {!grant.write && <span className="truncate">{n.title}</span>}
          <span className="ms-auto shrink-0 text-xs text-muted-foreground">
            {grant.write ? "Can edit" : "Read only"}
          </span>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          {n.documentType ? (
            grant.write && user && accessKey === "direct" ? (
              <DocumentSurface
                shareContext={context}
                note={{ ...n, shareSlug: null, gitSync: undefined }}
                writable
                manageable={false}
              />
            ) : (
              await renderPublic(n, actor, "share")
            )
          ) : grant.write ? (
            <NoteEditor
              key={id}
              noteId={id}
              initialTitle={n.title}
              initialAutoTitle={n.autoTitle}
              initialContent={n.content}
              initialCustomCss={n.customCss}
              initialTags={n.tags}
              initialRevision={n.revision}
              shareContext={context}
              shareSlug={null}
              shareView="edit"
              readPermission={n.readPermission}
              writePermission={n.writePermission}
              commentsEnabled={false}
              published={false}
              publicationSlug={null}
              publicationDescription=""
              publicationCover={null}
              publicationTopics={[]}
              folders={[]}
              folderId={null}
              canManage={false}
              imageUploadLimitMb={await readImageUploadLimit()}
              uploadOrigin={uploadOrigin()}
            />
          ) : (
            <MarkdownView
              internalSource={id}
              shareContext={context}
              content={n.content}
              assetQuery={assetQuery}
              uploadOrigin={uploadOrigin()}
              className="markdown prose prose-neutral dark:prose-invert mx-auto p-6"
            />
          )}
        </div>
      </div>
    </StandaloneHost>
  )
}
