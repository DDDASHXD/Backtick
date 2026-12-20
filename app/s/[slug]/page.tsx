import { mentionReaders } from "@/lib/server/mentions"
import {renderPublic} from "@/lib/plugins/documents"
import { Message01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { BacktickWordmark } from "@/components/backtick-wordmark"
import { CommentThread } from "@/components/comment-thread"
import { CommandPaletteButton } from "@/components/command-palette"
import { NoteEditor } from "@/components/note-editor"
import { ReaderArticle } from "@/components/reader-article"
import { ReaderChrome } from "@/components/reader-chrome"
import { SlideView } from "@/components/slide-view"
import { StandaloneHost } from "@/components/standalone-host"
import { uploadOrigin } from "@/lib/cookie"
import { readImageUploadLimit } from "@/lib/db"
import { canonicalNotePublicPath } from "@/lib/paths"
import { renderRecipe } from "@/lib/markdown-recipe"
import { markdownBody } from "@/lib/markdown-frontmatter"
import { getComments, getSharedNote } from "@/lib/server/queries"
import type { ShareView } from "@/lib/types"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Shared note",
  description: "A note shared with Backtick.",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
}

const shareMode = (
  saved: ShareView,
  requested: string | string[] | undefined,
  canEdit: boolean,
): ShareView => {
  if (requested === "view" || requested === "book") return requested
  if (requested === "slide" || requested === "slides") return "slide"
  if (requested === "edit" && canEdit) return "edit"
  return saved === "edit" && !canEdit ? "view" : saved
}

const SharePage = async ({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ view?: string | string[] }>
}) => {
  const [{ slug }, { view }] = await Promise.all([params, searchParams])
  const shared = await getSharedNote(slug)
  if (!shared) notFound()
  const { note } = shared
  const rendered = await renderPublic(note,shared.viewer,"share")
  const canEdit = shared.canWrite && note.shareView === "edit"
  const mode = shareMode(note.shareView, view, canEdit)
  const showEditor = mode === "edit"
  const stageMode = showEditor || mode === "slide"
  const sharePath = `/s/${encodeURIComponent(slug)}`
  const returnTo = view ? `${sharePath}?view=${mode}` : sharePath
  const assetQuery = `share=${encodeURIComponent(slug)}`
  const assetOrigin = uploadOrigin()
  const viewerId = shared.viewer?.id
  const comments = note.commentsEnabled
    ? await getComments(note.id, "share", viewerId, shared.canManage)
    : []
  const publishSettings = shared.canManage
    ? {
        published: note.published,
        publicationSlug: note.publicationSlug,
        publicationDescription: note.publicationDescription,
        publicationCover: note.publicationCover,
        publicationTopics: note.publicationTopics,
        publicationCommentsEnabled: note.publicationCommentsEnabled,
        publicationTitle: note.publicationTitle,
        publicationIndexable: note.publicationIndexable,
        publicationShowAuthor: note.publicationShowAuthor,
        publicationShowTopics: note.publicationShowTopics,
        publicationCommentAudience: note.publicationCommentAudience,
        authorName: shared.authorName,
        publicPath: canonicalNotePublicPath(shared.folders, note),
      }
    : {
        published: false,
        publicationSlug: null,
        publicationDescription: "",
        publicationCover: null,
        publicationTopics: [],
        publicPath: null,
      }

  const content = (
    <div
      className={cn(
        "min-h-svh bg-background",
        stageMode &&
          "grid h-svh grid-rows-[auto_minmax(0,1fr)] overflow-hidden",
      )}
    >
      <ReaderChrome
        label="Shared note"
        title={note.title}
        home={sharePath}
        mode={mode}
        canEdit={canEdit}
      >
        {showEditor ? <CommandPaletteButton compact /> : null}
        {note.commentsEnabled ? (
          <a
            href="#discussion"
            aria-label="Discussion"
            title="Discussion"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2"
          >
            <HugeiconsIcon
              icon={Message01Icon}
              className="size-4"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Discussion</span>
          </a>
        ) : null}
        <Link
          href={
            shared.workspaceNotePath ??
            (shared.viewer
              ? "/"
              : `/sign-in?next=${encodeURIComponent(returnTo)}`)
          }
          className="rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-muted focus-visible:ring-2"
        >
          {shared.workspaceNotePath
            ? "Workspace"
            : shared.viewer
              ? <BacktickWordmark />
              : "Sign in"}
        </Link>
      </ReaderChrome>
      <main
        id="reader-main"
        tabIndex={-1}
        className={cn(
          "min-w-0 scroll-mt-32",
          stageMode ? "min-h-0 overflow-y-auto" : "px-5 py-9 sm:px-8 sm:py-14",
        )}
      >
        {rendered !== undefined ? rendered : showEditor ? (
          <div className="h-full min-h-0">
            <NoteEditor
              people={shared.isMember ? await mentionReaders(note) : undefined}
              key={note.id}
              noteId={note.id}
              uploadOrigin={assetOrigin}
              imageUploadLimitMb={await readImageUploadLimit()}
              sharedEditorPreferences={shared.editorPreferences}
              initialTitle={note.title}
              initialAutoTitle={note.autoTitle}
              initialContent={note.content}
              initialCustomCss={note.customCss ?? ""}
              initialTags={note.tags}
              initialRevision={note.revision}
              shareSlug={note.shareSlug}
              shareView={note.shareView}
              shareContext={slug}
              readPermission={note.readPermission}
              writePermission={note.writePermission}
              commentsEnabled={note.commentsEnabled}
              {...publishSettings}
              folders={shared.folders}
              folderId={shared.canManage ? note.folderId : null}
              canManage={shared.canManage}
            />
          </div>
        ) : mode === "slide" ? (
          <div className="h-full min-h-0">
            <SlideView
              content={markdownBody(renderRecipe(note.content))}
              hideFrontmatter={false}
              assetQuery={assetQuery}
              uploadOrigin={assetOrigin}
            />
          </div>
        ) : (
          <ReaderArticle internalSource={note.id} shareContext={slug}
            title={note.title}
            author={shared.authorName}
            content={markdownBody(renderRecipe(note.content))}
            assetQuery={assetQuery}
            uploadOrigin={assetOrigin}
            book={mode === "book"}
          />
        )}
        {note.commentsEnabled ? (
          <div
            className={cn(
              "mx-auto mt-10 w-full max-w-2xl pb-10",
              stageMode && "px-5 sm:px-8",
            )}
          >
            <CommentThread
              key={note.id}
              noteId={note.id}
              comments={comments}
              context={{ surface: "share", address: slug }}
              returnTo={returnTo}
              signedIn={Boolean(shared.viewer)}
            />
          </div>
        ) : null}
      </main>
    </div>
  )
  return showEditor ? (
    <StandaloneHost noteId={shared.note.id}>{content}</StandaloneHost>
  ) : (
    content
  )
}

export default SharePage
