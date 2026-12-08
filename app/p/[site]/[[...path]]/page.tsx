import type { Metadata } from "next"
import type { ReactNode } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"

import { CommentThread } from "@/components/comment-thread"
import { MarkdownView } from "@/components/markdown-view"
import { folderChain, notePublicPath } from "@/lib/paths"
import { getComments, resolvePublic } from "@/lib/server/queries"
import { getCurrentUser } from "@/lib/server/session"
import { toNote } from "@/lib/db"
import type { NoteDocument } from "@/lib/types"

export const dynamic = "force-dynamic"

const PublicPage = async ({
  params,
}: {
  params: Promise<{ site: string; path?: string[] }>
}) => {
  const { site, path = [] } = await params
  const resolved = await resolvePublic([site, ...path])
  if (!resolved) notFound()
  const user = await getCurrentUser()

  if (resolved.kind === "folder") {
    const indexId = resolved.crumbs.length === 0 ? resolved.site.siteIndexNoteId : null
    const index = indexId
      ? resolved.notes.find((note) => note.id === indexId.toString())
      : null
    const folderId = resolved.folder._id.toString()
    const childFolders = resolved.folders.filter((folder) => folder.parentId === folderId)
    const childNotes = resolved.notes.filter((note) => note.folderId === folderId && note.id !== index?.id)
    return (
      <PublicFrame title={resolved.folder.name} siteSlug={resolved.site.siteSlug ?? site}>
        {index ? <Article note={index} signedIn={Boolean(user)} /> : null}
        <ul className="mx-auto grid max-w-2xl gap-2 px-6 py-6">
          {childFolders.map((folder) => {
            const chain = folderChain(resolved.folders, folder.id)
            const start = chain.findIndex((item) => item.id === resolved.site._id.toString())
            const tail = chain.slice(start + 1).map((item) => item.slug)
            return (
              <li key={folder.id}>
                <Link className="underline" href={`/p/${resolved.site.siteSlug}/${tail.join("/")}`}>
                  {folder.name}
                </Link>
              </li>
            )
          })}
          {childNotes.map((note) => (
            <li key={note.id}>
              <Link className="underline" href={notePublicPath(resolved.folders, note) ?? "#"}>
                {note.title}
              </Link>
            </li>
          ))}
        </ul>
      </PublicFrame>
    )
  }

  const note = toNote(resolved.note, true) as NoteDocument
  return (
    <PublicFrame title={note.title} description={note.publicationDescription} siteSlug={resolved.site?.siteSlug ?? note.publicationSlug ?? site}>
      {note.publicationCover ? (
        // User uploads are served by this app and are not passed through the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={note.publicationCover}
          alt=""
          className="mx-auto mt-8 max-h-80 w-full max-w-3xl rounded-xl object-cover px-6"
        />
      ) : null}
      <Article note={note} signedIn={Boolean(user)} />
    </PublicFrame>
  )
}

const PublicFrame = ({
  title,
  description,
  siteSlug,
  children,
}: {
  title: string
  description?: string
  siteSlug: string
  children: ReactNode
}) => (
  <main className="min-h-svh bg-background">
    <header className="border-b bg-card px-6 py-5">
      <div className="mx-auto max-w-3xl">
      <Link href={`/p/${siteSlug}`} className="text-xs font-medium text-muted-foreground hover:text-foreground">
        {siteSlug}
      </Link>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
    </header>
    {children}
  </main>
)

const Article = async ({ note, signedIn }: { note: NoteDocument; signedIn: boolean }) => {
  const comments = note.commentsEnabled ? await getComments(note.id) : []
  return (
    <>
      <article className="markdown prose prose-neutral dark:prose-invert mx-auto max-w-3xl px-6 py-10">
        <MarkdownView content={note.content} />
      </article>
      <CommentThread
        noteId={note.id}
        comments={comments}
        enabled={note.commentsEnabled}
        signedIn={signedIn}
      />
    </>
  )
}

export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ site: string; path?: string[] }>
}): Promise<Metadata> => {
  const { site, path = [] } = await params
  const resolved = await resolvePublic([site, ...path])
  if (!resolved) return { title: "Not found" }
  if (resolved.kind === "folder") {
    return { title: resolved.folder.name, robots: { index: true, follow: true } }
  }
  const note = toNote(resolved.note, false)
  return {
    title: note.title,
    description: note.publicationDescription,
    robots: { index: true, follow: true },
  }
}

export default PublicPage
