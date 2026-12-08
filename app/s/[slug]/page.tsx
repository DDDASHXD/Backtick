import Link from "next/link"
import { notFound } from "next/navigation"

import { CommentThread } from "@/components/comment-thread"
import { CommandPaletteButton } from "@/components/command-palette"
import { StandaloneHost } from "@/components/standalone-host"
import { MarkdownView } from "@/components/markdown-view"
import { NoteEditor } from "@/components/note-editor"
import { SlideView } from "@/components/slide-view"
import { getComments, getSharedNote } from "@/lib/server/queries"

export const dynamic = "force-dynamic"

const SharePage = async ({ params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params
  const shared = await getSharedNote(slug)
  if (!shared) notFound()
  const comments = shared.note.commentsEnabled ? await getComments(shared.note.id) : []
  const showEditor = shared.canWrite && shared.note.shareView === "edit"

  const content = (
    <main className="min-h-svh bg-background">
      <header className="flex items-center justify-between border-b bg-card px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{shared.authorName}</p>
          <h1 className="truncate text-sm font-semibold tracking-tight">{shared.note.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          {showEditor ? <CommandPaletteButton compact /> : null}
          {shared.viewer ? (
            <Link href="/" className="text-sm font-medium text-primary">
              Open WhackMD
            </Link>
          ) : (
            <Link href={`/sign-in?next=/s/${slug}`} className="text-sm font-medium text-primary">
              Sign in
            </Link>
          )}
        </div>
      </header>
      {showEditor ? (
        <div className="h-[calc(100svh-57px)]">
          <NoteEditor
            key={shared.note.id}
            noteId={shared.note.id}
            initialTitle={shared.note.title}
            initialAutoTitle={shared.note.autoTitle}
            initialContent={shared.note.content}
            initialTags={shared.note.tags}
            initialRevision={shared.note.revision}
            shareSlug={shared.note.shareSlug}
            shareView={shared.note.shareView}
            readPermission={shared.note.readPermission}
            writePermission={shared.note.writePermission}
            commentsEnabled={shared.note.commentsEnabled}
            published={shared.note.published}
            publicationSlug={shared.note.publicationSlug}
            publicationDescription={shared.note.publicationDescription}
            publicationCover={shared.note.publicationCover}
            publicationTopics={shared.note.publicationTopics}
            folders={shared.folders}
            folderId={shared.note.folderId}
            canManage={shared.canManage}
          />
        </div>
      ) : shared.note.shareView === "slide" ? (
        <div className="h-[calc(100svh-57px)]">
          <SlideView content={shared.note.content} />
        </div>
      ) : (
        <article
          className={
            shared.note.shareView === "book"
              ? "markdown prose prose-neutral dark:prose-invert mx-auto max-w-2xl px-6 py-10"
              : "markdown prose prose-neutral dark:prose-invert mx-auto max-w-3xl px-6 py-10"
          }
        >
          <MarkdownView content={shared.note.content} />
        </article>
      )}
      <CommentThread
        noteId={shared.note.id}
        comments={comments}
        enabled={shared.note.commentsEnabled}
        signedIn={Boolean(shared.viewer)}
      />
    </main>
  )
  return showEditor ? <StandaloneHost noteId={shared.note.id}>{content}</StandaloneHost> : content
}

export default SharePage
