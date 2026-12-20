import type { ObjectId } from "mongodb"
import { notFound } from "next/navigation"

import { FolderBrowser } from "@/components/folder-browser"
import { FolderTrail } from "@/components/folder-trail"
import { MarkdownView } from "@/components/markdown-view"
import { NoteEditor } from "@/components/note-editor"
import { DocumentSurface } from "@/components/document-surface"
import { AccessCheck } from "@/components/shared-controls"
import { StandaloneHost } from "@/components/standalone-host"
import { uploadOrigin } from "@/lib/cookie"
import { folders, oid, readImageUploadLimit, toNote } from "@/lib/db"
import { markdownBody } from "@/lib/markdown-frontmatter"
import { renderRecipe } from "@/lib/markdown-recipe"
import { resolveDocument, renderPublic } from "@/lib/plugins/documents"
import { loadSharedBrowser, loadSharedNoteTrail } from "@/lib/server/shared-browser"
import { grantContext, grantNote, itemPath } from "@/lib/server/grants"
import { getRenderUser } from "@/lib/server/session"

const accessKeyFromContext = (context: string) =>
  context === "grant:direct" ? "direct" : context.slice(6)

export const SharedItems = async ({
  userId,
  parent,
  context = grantContext(),
}: {
  userId: ObjectId | null
  parent?: ObjectId
  context?: string
}) => {
  const accessKey = accessKeyFromContext(context)
  const browser = await loadSharedBrowser({ userId, context, parent })
  return (
    <>
      {parent ? (
        <AccessCheck
          id={String(parent)}
          context={context}
          kind="folder"
          write={browser.writable}
        />
      ) : null}
      <FolderBrowser
        workspace={browser.workspace}
        userId={userId ? String(userId) : "guest"}
        folders={browser.folders}
        notes={browser.notes}
        bookmarks={browser.bookmarks}
        folderId={browser.folderId}
        view="files"
        shared={{
          accessKey,
          rootListing: !parent,
          listedNoteIds: parent ? undefined : browser.listedNoteIds,
          canCreate: Boolean(parent && browser.writable),
          emptyLabel: parent
            ? "Nothing in here yet."
            : "Notes and folders shared directly with your account will appear here.",
        }}
      />
    </>
  )
}

export const SharedItem = async ({
  kind,
  id,
  accessKey,
}: {
  kind: string
  id: string
  accessKey: string
}) => {
  const user = await getRenderUser()
  const userId = user?._id ?? null
  const context = grantContext(accessKey)
  const _id = oid(id)
  if (!_id) notFound()
  if (kind === "folder") {
    const folder = await (await folders()).findOne({ _id, deletedAt: null })
    if (!folder) notFound()
    return <SharedItems parent={_id} context={context} userId={userId} />
  }
  if (kind !== "note") notFound()
  const grant = await grantNote(id, userId, context)
  if (!grant) notFound()
  const actor = userId ? { id: String(userId) } : null
  const note = await resolveDocument(toNote(grant.note, true), actor)
  const trail = await loadSharedNoteTrail({
    workspaceId: grant.note.workspaceId,
    folderId: grant.note.folderId,
    userId,
    context,
  })
  const inApp = accessKey === "direct"
  const assetQuery = "share=" + encodeURIComponent(context + "/" + id)
  const workspace = { slug: "shared", name: "Shared with you" }

  if (inApp) {
    if (note.documentType) {
      return (
        <>
          <AccessCheck context={context} id={id} kind="note" write={grant.write} />
          {grant.write && user ? (
            <DocumentSurface
              shareContext={context}
              note={{ ...note, shareSlug: null, gitSync: undefined }}
              writable
              manageable={false}
            />
          ) : (
            await renderPublic(note, actor, "share")
          )}
        </>
      )
    }

    if (!grant.write) {
      return (
        <div className="workspace-page">
          <AccessCheck context={context} id={id} kind="note" write={false} />
          <article className="workspace-page-inner max-w-3xl">
            <FolderTrail
              workspace={workspace}
              folders={trail.folders}
              folderId={trail.folderId}
              leaf={note.title || "Untitled"}
              sharedAccessKey="direct"
            />
            <h1 className="workspace-title mt-3 wrap-anywhere">{note.title}</h1>
            <MarkdownView
              internalSource={id}
              shareContext={context}
              content={markdownBody(renderRecipe(note.content))}
              hideFrontmatter={false}
              assetQuery={assetQuery}
              uploadOrigin={uploadOrigin()}
              className="markdown prose prose-neutral dark:prose-invert mt-8 max-w-none prose-headings:tracking-tight"
            />
          </article>
        </div>
      )
    }

    return (
      <>
        <AccessCheck context={context} id={id} kind="note" write={grant.write} />
        <NoteEditor
          key={id}
          noteId={id}
          initialTitle={note.title}
          initialAutoTitle={note.autoTitle}
          initialContent={note.content}
          initialCustomCss={note.customCss}
          initialTags={note.tags}
          availableTags={trail.tags}
          initialRevision={note.revision}
          shareContext={context}
          shareSlug={null}
          shareView="edit"
          readPermission={note.readPermission}
          writePermission={note.writePermission}
          commentsEnabled={false}
          published={false}
          publicationSlug={null}
          publicationDescription=""
          publicationCover={null}
          publicationTopics={[]}
          folders={trail.folders}
          folderId={trail.folderId}
          canManage={false}
          workspace={workspace}
          sharedAccessKey="direct"
          imageUploadLimitMb={await readImageUploadLimit()}
          uploadOrigin={uploadOrigin()}
        />
      </>
    )
  }

  const parent = grant.note.folderId
  const back =
    parent && grant.scope.folder(parent).read
      ? itemPath(context, "folder", String(parent))
      : null
  return (
    <StandaloneHost noteId={id}>
      <div className="flex h-svh min-h-0 flex-col overflow-hidden">
        <AccessCheck
          context={context}
          id={id}
          kind="note"
          write={grant.write}
        />
        <header className="flex items-center gap-3 border-b px-5 py-3 text-sm">
          {back ? (
            <a href={back} className="hover:underline">
              Back
            </a>
          ) : null}
          {!grant.write ? <span className="truncate">{note.title}</span> : null}
          <span className="ms-auto shrink-0 text-xs text-muted-foreground">
            {grant.write ? "Can edit" : "Read only"}
          </span>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          {note.documentType ? (
            await renderPublic(note, actor, "share")
          ) : grant.write ? (
            <NoteEditor
              key={id}
              noteId={id}
              initialTitle={note.title}
              initialAutoTitle={note.autoTitle}
              initialContent={note.content}
              initialCustomCss={note.customCss}
              initialTags={note.tags}
              initialRevision={note.revision}
              shareContext={context}
              shareSlug={null}
              shareView="edit"
              readPermission={note.readPermission}
              writePermission={note.writePermission}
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
              content={note.content}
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
