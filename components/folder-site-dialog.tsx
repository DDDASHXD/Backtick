"use client"

import { ArrowDown01Icon, File01Icon, Folder01Icon, Globe02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import * as React from "react"

import { NoteAddressField, normalizeAddress, suggestedNoteSlug, useAddressStatus, useAuthorOrigin } from "@/components/note-address-field"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { copyText } from "@/lib/clipboard"
import {
  folderSiteDescriptionLimit,
  folderSitePath,
  folderSiteSettings,
  folderSiteTitleLimit,
  listFolderSiteContents,
} from "@/lib/folder-site"
import { publishFolder, unpublishFolder } from "@/lib/server/mutations"
import { isShareSlug } from "@/lib/slug"
import type { FolderRecord, NoteRecord } from "@/lib/types"

type SiteTab = "settings" | "pages"
type PageFilter = "all" | "published" | "needs-attention"
type SiteContents = ReturnType<typeof listFolderSiteContents>
type SiteEntry = SiteContents["entries"][number]

const Footer = ({ children }: { children: React.ReactNode }) => (
  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-popover px-4 py-3 sm:px-6">
    {children}
  </div>
)

const PublicLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a className={buttonVariants({ variant: "outline", size: "sm" })} href={href} target="_blank" rel="noopener noreferrer">
    {children}<span className="sr-only"> (new tab)</span>
  </a>
)

const SitePages = ({
  contents, workspaceSlug, sitePath, index, pending,
}: {
  contents: SiteContents
  workspaceSlug: string
  sitePath: string | null
  index: string
  pending: boolean
}) => {
  const [filter, setFilter] = React.useState<PageFilter>("all")
  const [search, setSearch] = React.useState("")
  const query = search.trim().toLowerCase()
  const { entries, sites } = contents
  const published = entries.filter((entry) => Boolean(entry.path)).length
  const filtered = entries.filter(({ title, path, note, folderLabel }) =>
    (filter === "all" || (filter === "published" ? Boolean(path) : !path)) &&
    (!query || `${title} ${note.title} ${folderLabel} ${path ?? ""}`.toLowerCase().includes(query)),
  )
  const filters = [
    { id: "all", name: "All notes", count: entries.length },
    { id: "published", name: "Published", count: published },
    { id: "needs-attention", name: "Needs attention", count: entries.length - published },
  ] as const

  return (
    <div className="grid gap-5">
      <header className="grid gap-1">
        <h3 className="text-base font-semibold">Site pages</h3>
        <p className="max-w-prose text-sm text-muted-foreground">
          Subfolders appear on the public site automatically. To show a note there, open its Publish settings and publish it individually.
        </p>
      </header>
      {entries.length ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-0.5" role="group" aria-label="Filter site pages by status">
              {filters.map(({ id, name, count }) => (
                <Button key={id} size="sm" variant={filter === id ? "outline" : "ghost"} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                  {name} <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                </Button>
              ))}
            </div>
            <Input type="search" aria-label="Find a note" placeholder="Find a note…" className="max-w-full sm:max-w-52" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          {filtered.length ? (
            <ul className="min-w-0 divide-y overflow-hidden rounded-xl border">
              {filtered.map(({ note, folderLabel, title, path }) => {
                const home = note.id === index && Boolean(path)
                const publicPath = sitePath && path ? home ? sitePath : `${sitePath}${path}` : null
                const status = path ? publicPath ? "Live" : "Published · site not live" : note.published ? "Address unavailable" : "Unpublished"
                return (
                  <li key={note.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-4">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <HugeiconsIcon icon={File01Icon} className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <div className="grid min-w-0 gap-0.5">
                        <span className="font-medium wrap-anywhere">{title}</span>
                        <p className="text-xs wrap-anywhere text-muted-foreground">
                          {folderLabel || "Site folder"} · {status}{home ? " · Home page" : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {publicPath ? <PublicLink href={publicPath}>View page</PublicLink> : null}
                      {!pending ? (
                        <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/w/${workspaceSlug}/note/${note.id}?panel=publish`} prefetch={false} aria-label={`Open Publish settings for ${title}`}>
                          {note.published ? "Publication settings" : "Open Publish"}
                        </Link>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : <p role="status" className="rounded-xl border border-dashed p-4 text-muted-foreground">No notes match this filter.</p>}
        </div>
      ) : (
        <div className="grid gap-1 rounded-xl border border-dashed p-4">
          <p className="font-medium">No notes in this site’s folders yet</p>
          <p className="text-sm text-muted-foreground">Create a note in this folder or a subfolder, then publish it from the note’s Publish tab.</p>
        </div>
      )}
      {sites.length ? (
        <section aria-label="Nested sites" className="grid gap-2 border-t pt-4">
          <h4 className="font-semibold">Nested sites</h4>
          <p className="text-sm text-muted-foreground">These folders manage their pages separately, even when offline.</p>
          <ul className="grid gap-2">
            {sites.map(({ folder, label }) => (
              <li key={folder.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
                <span className="flex min-w-0 items-center gap-2 wrap-anywhere">
                  <HugeiconsIcon icon={Folder01Icon} className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {label}
                </span>
                {folder.publishedAt && folder.siteSlug
                  ? <PublicLink href={folderSitePath(folder.siteSlug)}>Open site</PublicLink>
                  : <span className="text-xs text-muted-foreground">Offline</span>}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

const SitePreview = ({
  path, title, description, home, pages,
}: {
  path: string
  title: string
  description: string
  home: SiteEntry | undefined
  pages: SiteEntry[]
}) => {
  const origin = useAuthorOrigin()
  const listedPages = pages.filter(({ note }) => note.id !== home?.note.id)
  return (
    <aside aria-label="Private site preview" className="grid min-w-0 content-start gap-3 md:sticky md:top-0">
      <div>
        <h3 className="font-semibold">Home page preview</h3>
        <p className="mt-1 text-xs text-muted-foreground">Private preview of this site’s layout and branding.</p>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="grid gap-1 border-b bg-muted/40 px-4 py-3">
          <p className="text-xs break-all text-muted-foreground">{origin}{path}</p>
          <p className="font-semibold wrap-anywhere">{title}</p>
        </div>
        <div className="grid gap-2 px-4 py-5">
          <p className="text-xs font-medium text-muted-foreground">{home ? "Published note" : "Site overview"}</p>
          <p className="text-xl font-semibold tracking-tight wrap-anywhere">{home?.title || title}</p>
          {description ? <p className="line-clamp-3 text-sm wrap-anywhere text-muted-foreground">{description}</p> : null}
          <p className="mt-2 border-t pt-2 text-xs font-medium">{listedPages.length === 1 ? "1 page" : `${listedPages.length} pages`}</p>
          {listedPages.length ? (
            <ul className="grid gap-2">
              {listedPages.slice(0, 3).map(({ note, title }) => (
                <li key={note.id} className="flex items-start gap-2 text-sm wrap-anywhere text-muted-foreground">
                  <HugeiconsIcon icon={File01Icon} className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{title}
                </li>
              ))}
            </ul>
          ) : <p className="text-xs text-muted-foreground">Publish notes to add pages to the site navigation.</p>}
        </div>
      </div>
    </aside>
  )
}

export const FolderSiteDialog = ({
  folder, folders, notes, workspaceSlug, onClose,
}: {
  folder: FolderRecord
  folders: FolderRecord[]
  notes: NoteRecord[]
  workspaceSlug: string
  onClose: () => void
}) => {
  const id = React.useId()
  const [tab, setTab] = React.useState<SiteTab>("settings")
  const settingsTab = React.useRef<HTMLButtonElement>(null)
  const pagesTab = React.useRef<HTMLButtonElement>(null)
  const offlineButton = React.useRef<HTMLButtonElement>(null)
  const cancelButton = React.useRef<HTMLButtonElement>(null)
  const suggestedSlug = isShareSlug(folder.slug) ? folder.slug : suggestedNoteSlug(folder.name)
  const [saved, setSaved] = React.useState(() => ({
    ...folderSiteSettings(folder),
    slug: folder.siteSlug,
    online: Boolean(folder.publishedAt && folder.siteSlug),
    index: folder.siteIndexNoteId ?? "",
  }))
  const [draft, setDraft] = React.useState(() => ({ ...saved, slug: saved.slug ?? suggestedSlug }))
  const [confirming, setConfirming] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [feedback, setFeedback] = React.useState<string | null>(null)
  const [pending, startAction] = React.useTransition()
  const origin = useAuthorOrigin()

  const contents = React.useMemo(() => listFolderSiteContents(folder, folders, notes), [folder, folders, notes])
  const pages = contents.entries.filter((entry) => Boolean(entry.path))
  const home = pages.find(({ note }) => note.id === draft.index)
  const validIndex = !draft.index || Boolean(home)
  const slug = normalizeAddress(draft.slug)
  const addressUrl = `/api/workspaces/${encodeURIComponent(workspaceSlug)}/folders/${encodeURIComponent(folder.id)}/address?${new URLSearchParams({ slug })}`
  const addressStatus = useAddressStatus(addressUrl, slug, tab === "settings" && !confirming)
  const settings = { title: draft.title.trim(), description: draft.description.trim(), indexable: draft.indexable }
  const isDirty = saved.slug !== slug || saved.index !== draft.index || saved.title !== settings.title ||
    saved.description !== settings.description || saved.indexable !== settings.indexable
  const locked = pending || confirming
  const canSave = !locked && isShareSlug(slug) && addressStatus !== "taken" && validIndex && (!saved.online || isDirty)
  const savedPath = saved.slug ? folderSitePath(saved.slug) : null

  const goToTab = (next: SiteTab) => {
    setTab(next)
    const target = next === "settings" ? settingsTab : pagesTab
    target.current?.focus()
  }

  React.useEffect(() => {
    if (confirming) cancelButton.current?.focus()
  }, [confirming])

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSave) return
    setError(null)
    setFeedback(null)
    startAction(async () => {
      try {
        const result = await publishFolder(workspaceSlug, folder.id, slug, draft.index || null, settings)
        if (!result.ok) {
          setError(result.error)
          return
        }
        const next = { ...settings, slug, index: draft.index, online: true }
        setSaved(next)
        setDraft(next)
        setFeedback(saved.online ? "Site changes saved." : "Site is now online.")
      } catch {
        setError("Could not save this site. Try again.")
      }
    })
  }

  const takeOffline = () => {
    if (!confirming || pending) return
    setError(null)
    setFeedback(null)
    startAction(async () => {
      try {
        const result = await unpublishFolder(workspaceSlug, folder.id)
        if (!result.ok) {
          setError(result.error)
          return
        }
        const next = { ...saved, online: false }
        setSaved(next)
        setDraft({ ...next, slug: next.slug ?? suggestedSlug })
        setConfirming(false)
        setFeedback("Site is offline. Address, settings, and note publication statuses were kept.")
      } catch {
        setError("Could not take this site offline. Try again.")
      }
    })
  }

  const copySite = async () => {
    if (!savedPath) return
    setError(null)
    setFeedback(null)
    if (await copyText(`${origin}${savedPath}`)) setFeedback("Site link copied.")
    else setError("Could not copy the link. Open the site to copy its address.")
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose() }}>
      <DialogContent
        className="flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)] sm:max-w-5xl"
        initialFocus={settingsTab}
        showCloseButton={!pending}
      >
        <DialogHeader className="shrink-0 px-4 pt-5 pe-12 pb-3 sm:px-6">
          <DialogTitle>Manage folder site</DialogTitle>
          <DialogDescription className="wrap-anywhere">{folder.name}</DialogDescription>
        </DialogHeader>
        <Tabs
          value={tab}
          onValueChange={(value) => { if (!pending && (value === "settings" || value === "pages")) setTab(value) }}
          className="min-h-0 gap-0"
        >
          <div className="shrink-0 border-b px-4 sm:px-6">
            <TabsList aria-label="Folder site" variant="line" className="gap-2 p-0 group-data-horizontal/tabs:h-11">
              <TabsTrigger value="settings" ref={settingsTab} disabled={pending && tab !== "settings"} className="px-3 after:bottom-0!">Settings</TabsTrigger>
              <TabsTrigger value="pages" ref={pagesTab} disabled={pending && tab !== "pages"} className="px-3 after:bottom-0!">Pages</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="settings" keepMounted className="settings-fields flex min-h-0 flex-col [&[hidden]]:hidden">
            <form onSubmit={save} aria-busy={pending} className="flex min-h-0 flex-col">
              <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
                <div className="grid gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-start lg:gap-8">
                  <div className="grid min-w-0 gap-5">
                    <section aria-label="Site status" className="grid gap-2 rounded-xl border bg-muted/35 p-3">
                      <h3 className="flex items-center gap-2 font-semibold">
                        <HugeiconsIcon icon={Globe02Icon} className={saved.online ? "size-4 text-brand-accent" : "size-4 text-muted-foreground"} aria-hidden="true" />
                        {saved.online ? "Live on the web" : savedPath ? "Site offline" : "Not published"}
                      </h3>
                      {savedPath ? <p className="text-xs break-all text-muted-foreground">{origin}{savedPath}</p> : null}
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {pages.length ? `${pages.length} published ${pages.length === 1 ? "page" : "pages"}.` : "No published pages yet. Publishing the site does not publish its notes."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {saved.online && savedPath ? (
                          <>
                            <PublicLink href={savedPath}>Open site</PublicLink>
                            <Button type="button" size="sm" variant="outline" onClick={() => void copySite()} disabled={locked}>Copy site link</Button>
                          </>
                        ) : null}
                        <Button type="button" size="sm" variant="outline" onClick={() => goToTab("pages")} disabled={pending}>Manage pages</Button>
                      </div>
                    </section>

                    <fieldset disabled={locked} className="grid min-w-0 gap-4">
                      <div>
                        <h3 className="font-semibold">Site details</h3>
                        <p className="mt-1 text-xs text-muted-foreground">Customize the public site without renaming the workspace folder.</p>
                      </div>
                      <div className="grid min-w-0 gap-1.5">
                        <NoteAddressField id={`${id}-address`} title={folder.name} value={draft.slug} prefix="/p/" label="Site address" placeholder="site-address" suggestionLabel="Use folder name" status={addressStatus} onChange={(slug) => setDraft((current) => ({ ...current, slug }))} />
                        {saved.online && saved.slug !== slug ? <p className="text-xs text-muted-foreground">Changing the address replaces the existing site and page URLs.</p> : null}
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`${id}-title`}>Site title</Label>
                        <Input id={`${id}-title`} value={draft.title} placeholder={folder.name} maxLength={folderSiteTitleLimit} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`${id}-description`}>Site description</Label>
                        <Textarea id={`${id}-description`} aria-describedby={`${id}-description-hint`} value={draft.description} placeholder="What are these pages about?" maxLength={folderSiteDescriptionLimit} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
                        <p id={`${id}-description-hint`} className="text-xs text-muted-foreground">Shown on the generated home page and in link previews for the site.</p>
                      </div>
                      <div className="grid min-w-0 gap-1.5">
                        <Label htmlFor={`${id}-index`}>Home page</Label>
                        <select
                          id={`${id}-index`}
                          value={draft.index}
                          onChange={(event) => setDraft({ ...draft, index: event.target.value })}
                          data-slot="native-select"
                          aria-invalid={!validIndex || undefined}
                          aria-describedby={`${id}-index-hint`}
                          className="w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-sm"
                        >
                          <option value="">Generated page list</option>
                          {!validIndex ? <option value={draft.index} disabled>Previous home page is unavailable</option> : null}
                          {pages.map(({ note, title, path }) => <option key={note.id} value={note.id}>{title} ({path})</option>)}
                        </select>
                        <p id={`${id}-index-hint`} className={validIndex ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>
                          {validIndex ? "Show a generated list or use a published note as the home page." : "Choose another published note or the generated list."}
                        </p>
                      </div>
                      <details className="group/advanced rounded-lg border bg-background/40 open:bg-background">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg p-3 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                          <span>
                            <span className="block font-medium">Advanced settings</span>
                            <span className="text-xs text-muted-foreground">Search engine visibility</span>
                          </span>
                          <HugeiconsIcon icon={ArrowDown01Icon} className="size-4 shrink-0 text-muted-foreground group-open/advanced:rotate-180" aria-hidden="true" />
                        </summary>
                        <label className="flex cursor-pointer items-center justify-between gap-4 border-t p-3">
                          <span>
                            <span className="block font-medium">Allow search indexing</span>
                            <span className="text-xs text-muted-foreground">Turning this off applies to this site and its pages, but does not make them private.</span>
                          </span>
                          <Switch className="shrink-0" disabled={locked} checked={draft.indexable} onCheckedChange={(indexable) => setDraft({ ...draft, indexable })} />
                        </label>
                      </details>
                    </fieldset>
                    {confirming ? (
                      <div role="group" aria-label="Take site offline" className="grid gap-3 rounded-lg border border-destructive/25 bg-destructive/5 p-3">
                        <p>Take this site offline? Its public URLs will stop working. Note settings and nested sites won’t change.{isDirty ? " Unsaved site edits will be discarded." : ""}</p>
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button type="button" ref={cancelButton} variant="outline" size="sm" disabled={pending} onClick={() => { setConfirming(false); offlineButton.current?.focus() }}>Cancel</Button>
                          <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={takeOffline}>{pending ? "Taking offline…" : "Take offline"}</Button>
                        </div>
                      </div>
                    ) : null}
                    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
                    {feedback ? <p role="status" className="text-sm text-muted-foreground">{feedback}</p> : null}
                  </div>
                  <SitePreview
                    path={isShareSlug(slug) ? folderSitePath(slug) : "/p/"}
                    title={settings.title || folder.name}
                    description={home ? home.note.publicationDescription : settings.description}
                    home={home}
                    pages={pages}
                  />
                </div>
              </div>
              <Footer>
                {saved.online ? <Button type="button" ref={offlineButton} variant="ghost" disabled={pending} onClick={() => { setError(null); setFeedback(null); setConfirming(true) }}>Take offline</Button> : <span />}
                <Button type="submit" disabled={!canSave}>{pending && !confirming ? "Saving…" : saved.online ? "Save changes" : "Publish site"}</Button>
              </Footer>
            </form>
          </TabsContent>
          <TabsContent value="pages" keepMounted className="settings-fields flex min-h-0 flex-col [&[hidden]]:hidden">
            <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
              {!saved.online && !folder.siteOffline && !folder.publishedAt ? (
                <p className="mb-4 rounded-lg border bg-muted/35 p-3 text-sm text-muted-foreground">
                  Until this folder becomes a site, published notes may have their own public URLs or belong to a parent site.
                </p>
              ) : null}
              <SitePages contents={contents} workspaceSlug={workspaceSlug} sitePath={saved.online ? savedPath : null} index={saved.index} pending={pending} />
            </div>
            <Footer>
              <Button variant="outline" onClick={() => goToTab("settings")}>Site settings</Button>
              <Button disabled={pending} onClick={onClose}>Done</Button>
            </Footer>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
