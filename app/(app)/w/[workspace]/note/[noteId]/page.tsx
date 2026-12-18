import { NoteComments } from "@/components/note-comments"
import {DocumentSurface} from "@/components/document-surface"
import {ExtensionSlot} from "@/components/extension-slots"
import Link from "next/link"
import { notFound } from "next/navigation"

import { FolderTrail } from "@/components/folder-trail"
import { NoteEditor } from "@/components/note-editor"
import { MarkdownView } from "@/components/markdown-view"
import { uploadOrigin } from "@/lib/cookie"
import { memberships, users, readExperimentals, readImageUploadLimit, oid } from "@/lib/db"
import { renderRecipe } from "@/lib/markdown-recipe"
import { markdownBody } from "@/lib/markdown-frontmatter"
import { canReadNote, canManageNote, canWriteNote } from "@/lib/permissions"
import { getNoteForUser, getShellData } from "@/lib/server/queries"
import { restoreNote } from "@/lib/server/mutations"
import { tagsForNotes } from "@/lib/workspace-notes"

const NotePage = async ({
  params,
  searchParams,
}: {
  params: Promise<{ workspace: string; noteId: string }>
  searchParams: Promise<{ draft?: string | string[]; panel?: string | string[] }>
}) => {
  const [{ workspace, noteId }, { draft, panel }] = await Promise.all([params, searchParams])
  const loaded = await getNoteForUser(workspace, noteId, draft === "quick")
  if (!loaded) notFound()
  const viewer = { id: loaded.user.id }
  const membership = { role: loaded.workspace.role }
  const writable = canWriteNote(viewer, loaded.note, membership)
  const manageable = canManageNote(viewer, loaded.note, membership)
  const assetOrigin = uploadOrigin()

  if (loaded.note.deletedAt) {
    return (
      <div className="workspace-page">
        <div className="workspace-page-inner grid max-w-3xl gap-5">
          <h1 className="workspace-title wrap-anywhere">{loaded.note.title}</h1>
          <div className="grid gap-3 rounded-2xl bg-workspace-tile/65 p-5">
            <p className="text-sm text-muted-foreground">This note is in the trash.</p>
            <form
              action={async () => {
                "use server"
                await restoreNote(workspace, noteId)
              }}
            >
              <button className="rounded-full bg-primary px-3 py-2 text-sm text-primary-foreground" type="submit">
                Restore
              </button>
            </form>
            <Link href={`/w/${workspace}?view=trash`} className="text-sm text-muted-foreground hover:text-foreground">
              Back to trash
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const withComments = (children: React.ReactNode) => (
    <NoteComments key={loaded.note.id} noteId={loaded.note.id} viewer={loaded.user} manager={manageable}>
      {children}
    </NoteComments>
  )
  if(loaded.note.documentType) return withComments(<DocumentSurface key={loaded.note.id} note={loaded.note} writable={writable} manageable={manageable}/>)

  const people = []
  if ((await readExperimentals()).todos) {
    const members = await (await memberships()).find({ workspaceId: oid(loaded.workspace.id)! }).toArray()
    const ids = members.filter(member =>
      canReadNote({ id: member.userId.toString() }, loaded.note, member)
    ).map(member => member.userId)
    const readers = await (await users()).find(
      { _id: { $in: ids }, disabled: { $ne: true } },
      { projection: { name: 1, email: 1 } }
    ).sort({ name: 1 }).toArray()
    for (const reader of readers) people.push({ id: reader._id.toString(), name: reader.name, email: reader.email })
  }

  if (!writable) {
    return withComments(
      <div className="workspace-page">
        <article className="workspace-page-inner max-w-3xl">
          <FolderTrail
            workspace={loaded.workspace}
            folders={loaded.folders}
            folderId={loaded.note.folderId}
            quickNote={loaded.note.quick}
            leaf={loaded.note.title || "Untitled"}
          />
          <h1 className="workspace-title mt-3 wrap-anywhere">{loaded.note.title}</h1>
          <MarkdownView
            people={people}
            content={markdownBody(renderRecipe(loaded.note.content))}
            hideFrontmatter={false}
            assetQuery={`note=${encodeURIComponent(noteId)}`}
            uploadOrigin={assetOrigin}
            className="markdown prose prose-neutral dark:prose-invert mt-8 max-w-none prose-headings:tracking-tight"
          />
        </article>
      </div>
    )
  }

  const shell = await getShellData()
  const availableTags = tagsForNotes(
    (shell?.trees[workspace]?.notes ?? []).filter((note) => !note.deletedAt)
  ).flatMap(({ tag }) => (tag === null ? [] : [tag]))

  return withComments(
    <ExtensionSlot name="editor" note={loaded.note} writable={writable} manageable={manageable} initialContent={loaded.note.content}><NoteEditor
      people={people}
      key={loaded.note.id}
      noteId={loaded.note.id}
      uploadOrigin={assetOrigin}
      imageUploadLimitMb={await readImageUploadLimit()}
      initialTitle={loaded.note.title}
      initialAutoTitle={loaded.note.autoTitle}
      initialContent={loaded.note.content}
      initialCustomCss={loaded.note.customCss ?? ""}
      initialTags={loaded.note.tags}
      availableTags={availableTags}
      initialRevision={loaded.note.revision}
      shareSlug={loaded.note.shareSlug}
      shareView={loaded.note.shareView}
      readPermission={loaded.note.readPermission}
      writePermission={loaded.note.writePermission}
      commentsEnabled={loaded.note.commentsEnabled}
      published={manageable && loaded.note.published}
      publicationSlug={manageable ? loaded.note.publicationSlug : null}
      publicationDescription={manageable ? loaded.note.publicationDescription : ""}
      publicationCover={manageable ? loaded.note.publicationCover : null}
      publicationTopics={manageable ? loaded.note.publicationTopics : []}
      {...(manageable ? {
        publicationCommentsEnabled: loaded.note.publicationCommentsEnabled,
        publicationTitle: loaded.note.publicationTitle,
        publicationIndexable: loaded.note.publicationIndexable,
        publicationShowAuthor: loaded.note.publicationShowAuthor,
        publicationShowTopics: loaded.note.publicationShowTopics,
        publicationCommentAudience: loaded.note.publicationCommentAudience,
        authorName: loaded.authorName,
      } : {})}
      folders={loaded.folders}
      folderId={loaded.note.folderId}
      quickNote={loaded.note.quick}
      canManage={manageable}
      initialAuthorTab={manageable && panel === "publish" ? "publish" : undefined}
      workspace={{ slug: loaded.workspace.slug, name: loaded.workspace.name }}
      gitSync={loaded.note.gitSync}
    /></ExtensionSlot>
  )
}

export default NotePage
