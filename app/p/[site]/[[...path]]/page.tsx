import {resolveDocument,renderPublic} from "@/lib/plugins/documents"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import * as React from "react"

import { CommentThread } from "@/components/comment-thread"
import { ReaderArticle } from "@/components/reader-article"
import { ReaderChrome } from "@/components/reader-chrome"
import {
  ReaderBreadcrumbs,
  ReaderFolderContents,
  ReaderPageLinks,
  ReaderSiteNavigation,
} from "@/components/reader-site-navigation"
import { appUrl, uploadOrigin } from "@/lib/cookie"
import { oid, toFolder, toNote } from "@/lib/db"
import { renderRecipe } from "@/lib/markdown-recipe"
import { markdownBody } from "@/lib/markdown-frontmatter"
import { folderChain } from "@/lib/paths"
import { canManageNote } from "@/lib/permissions"
import { readerCoverSource } from "@/lib/reader-assets"
import { buildReaderSite, readerNeighbors } from "@/lib/reader-site"
import { canPostPublicationComment } from "@/lib/server/note-surfaces"
import { getComments, membershipFor, resolvePublic } from "@/lib/server/queries"
import { getCurrentUser } from "@/lib/server/session"
import type { NoteRecord } from "@/lib/types"

export const dynamic = "force-dynamic"

type PublicPageProps = { params: Promise<{ site: string; path?: string[] }> }
const loadPublication = React.cache((site: string, path: string) =>
  resolvePublic([site, ...(JSON.parse(path) as string[])]),
)
const assetContext = (canonicalPath: string) =>
  `publication=${encodeURIComponent(canonicalPath)}`
const publicTitle = (note: NoteRecord) => note.publicationTitle || note.title

const PublicDiscussion = async ({
  note,
  address,
}: {
  note: NoteRecord
  address: string
}) => {
  const user = await getCurrentUser()
  const viewerId = user?._id.toString()
  const viewer = viewerId ? { id: viewerId } : null
  const workspaceId = oid(note.workspaceId)
  const membership =
    user && workspaceId ? await membershipFor(user._id, workspaceId) : null
  const canManage = canManageNote(viewer, note, membership)
  const comments = await getComments(
    note.id,
    "publication",
    viewerId,
    canManage,
  )
  return (
    <div className="mt-10">
      <CommentThread
        key={note.id}
        noteId={note.id}
        comments={comments}
        context={{ surface: "publication", address }}
        returnTo={address}
        signedIn={Boolean(user)}
        canPost={canPostPublicationComment(viewer, note, membership)}
        audience={note.publicationCommentAudience}
      />
    </div>
  )
}

const PublicPage = async ({ params }: PublicPageProps) => {
  const { site, path = [] } = await params
  const resolved = await loadPublication(site, JSON.stringify(path))
  if (!resolved) notFound()
  const requestedPath = `/p/${[site, ...path].map(encodeURIComponent).join("/")}`
  const { canonicalPath, folder } = resolved
  if (requestedPath !== canonicalPath) redirect(canonicalPath)

  const rawNote =
    resolved.kind === "note"
      ? toNote(resolved.note, true)
      : resolved.indexNote
  const actor = await getCurrentUser()
  const viewer = actor ? {id:actor._id.toString()} : null
  const note = rawNote ? await resolveDocument(rawNote,viewer) : null
  const rendered = note ? await renderPublic(note,viewer,"publish") : undefined
  const siteRecord = resolved.site ? toFolder(resolved.site) : null
  const isSiteHome = resolved.kind === "folder" && resolved.folder._id.equals(resolved.site._id)
  const title = note ? publicTitle(note) : ((isSiteHome && siteRecord?.siteTitle) || folder?.name || site)
  const index = resolved.pages.find((page) => page.id === siteRecord?.siteIndexNoteId)
  const indexId = index?.id ?? null
  const documentation = siteRecord
    ? buildReaderSite({
        site: { ...siteRecord, name: siteRecord.siteTitle || (index ? publicTitle(index) : siteRecord.name) },
        folders: resolved.folders,
        pages: resolved.pages.map((page) => ({ ...page, title: publicTitle(page) })),
        indexId,
      })
    : null
  const folderId = folder?._id.toString() ?? null
  const folderTrail = documentation
    ? folderChain(resolved.folders, folderId)
    : []
  const siteStart = folderTrail.findIndex((item) => item.id === siteRecord?.id)
  const trail = siteStart >= 0 ? folderTrail.slice(siteStart + 1) : []
  const root = documentation?.root
  const home = root?.href ?? canonicalPath
  const trailLinks = trail.reduce<{ title: string; href: string }[]>(
    (items, item) => {
      const parent = items.at(-1)?.href ?? home
      items.push({
        title: item.name,
        href: `${parent}/${encodeURIComponent(item.slug)}`,
      })
      return items
    },
    [],
  )
  const breadcrumbItems = root
    ? [
        { title: root.title, href: home },
        ...trailLinks,
        ...(resolved.kind === "note" ? [{ title, href: canonicalPath }] : []),
      ]
    : []
  const current =
    resolved.kind === "note" && note?.id !== indexId
      ? (note?.id ?? "")
      : (folderId ?? "")
  const branch = folderId
    ? documentation?.branchesById.get(folderId)
    : undefined
  const hasFolderContents = Boolean(branch && (branch.pages.length || branch.branches.length))
  const neighbors = documentation
    ? readerNeighbors(documentation.ordered, note?.id ?? current)
    : {}
  const assetQuery = assetContext(canonicalPath)
  const assetOrigin = uploadOrigin()
  const cover = readerCoverSource(note?.publicationCover, assetQuery, assetOrigin)

  return (
    <div className="min-h-svh bg-background">
      <ReaderChrome
        label={root ? "Documentation" : "Published note"}
        title={siteRecord?.siteTitle || siteRecord?.name || title}
        home={home}
      >
        {note?.publicationCommentsEnabled ? (
          <a
            href="#discussion"
            className="rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2"
          >
            Discussion
          </a>
        ) : null}
      </ReaderChrome>
      <main
        id="reader-main"
        tabIndex={-1}
        className={
          root
            ? "mx-auto w-full max-w-7xl items-start gap-8 px-5 pt-6 pb-12 sm:px-8 lg:grid lg:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)] lg:pt-10 xl:gap-14"
            : "mx-auto w-full max-w-5xl px-5 py-9 sm:px-8 sm:py-14"
        }
      >
        {root ? (
          <ReaderSiteNavigation
            key={current}
            root={root}
            current={current}
            trail={trail.map((item) => item.id)}
          />
        ) : null}
        <div className="min-w-0">
          {breadcrumbItems.length > 1 ? (
            <ReaderBreadcrumbs items={breadcrumbItems} />
          ) : null}
          {note ? rendered !== undefined ? rendered : (
            <ReaderArticle
              title={title}
              author={resolved.authorName}
              description={note.publicationDescription}
              cover={cover}
              topics={note.publicationShowTopics === false ? [] : note.publicationTopics}
              content={markdownBody(renderRecipe(note.content))}
              assetQuery={assetQuery}
              uploadOrigin={assetOrigin}
              hasSiteNavigation={Boolean(root)}
            />
          ) : (
            <header className="mb-8 grid gap-2 border-b pb-7 sm:mb-10">
              <p className="text-xs font-semibold tracking-wider text-brand-accent uppercase">
                {current === root?.id ? "Site overview" : "Folder overview"}
              </p>
              <h1 className="text-4xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-5xl">
                {title}
              </h1>
              {isSiteHome && siteRecord?.siteDescription ? (
                <p className="max-w-prose text-muted-foreground wrap-anywhere">{siteRecord.siteDescription}</p>
              ) : null}
              {branch?.pageCount ? (
                <p className="text-sm text-muted-foreground">
                  {branch.pageCount} published{" "}
                  {branch.pageCount === 1 ? "page" : "pages"}
                </p>
              ) : null}
            </header>
          )}
          {resolved.kind === "folder" && (!note || hasFolderContents) ? (
            <div className={note ? "mt-10 border-t pt-7" : undefined}>
              <ReaderFolderContents branch={branch} />
            </div>
          ) : null}
          <ReaderPageLinks {...neighbors} />
          {note?.publicationCommentsEnabled ? (
            <PublicDiscussion note={note} address={canonicalPath} />
          ) : null}
        </div>
      </main>
    </div>
  )
}

export const generateMetadata = async ({
  params,
}: PublicPageProps): Promise<Metadata> => {
  const { site, path = [] } = await params
  const resolved = await loadPublication(site, JSON.stringify(path))
  if (!resolved)
    return { title: "Not found", robots: { index: false, follow: false } }
  const note =
    resolved.kind === "note" ? toNote(resolved.note, false) : resolved.indexNote
  const isSiteHome = resolved.kind === "folder" && resolved.folder._id.equals(resolved.site._id)
  const title = (isSiteHome && resolved.site?.siteTitle) ||
    (note ? publicTitle(note) : (resolved.folder?.name ?? site))
  const description =
    (isSiteHome && resolved.site?.siteDescription) ||
    note?.publicationDescription?.trim() ||
    (note
      ? `${title} is published with Backtick.`
      : `Browse the published pages in ${title}.`)
  const metadataBase = new URL(appUrl())
  const url = new URL(resolved.canonicalPath, metadataBase)
  const cover = readerCoverSource(
    note?.publicationCover,
    assetContext(resolved.canonicalPath),
    uploadOrigin(),
  )
  const image = cover ? new URL(cover, metadataBase) : undefined
  return {
    title,
    description,
    metadataBase,
    alternates: { canonical: url },
    robots: { index: resolved.site?.siteIndexable !== false && note?.publicationIndexable !== false, follow: true },
    openGraph: {
      title,
      description,
      url,
      siteName: resolved.site?.siteTitle || resolved.site?.name || "Backtick",
      ...(note
        ? {
            type: "article",
            publishedTime: note.publishedAt ?? undefined,
            authors: resolved.authorName ? [resolved.authorName] : undefined,
            tags: note.publicationShowTopics === false ? undefined : note.publicationTopics,
          }
        : { type: "website" }),
      images: image ? [{ url: image, alt: title }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [{ url: image, alt: title }] : undefined,
    },
  }
}

export default PublicPage
