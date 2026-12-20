"use client"

import { ArrowDown01Icon, Cancel01Icon, Globe02Icon, Image01Icon, Link01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"
import { toast } from "sonner"

import { normalizeAddress, NoteAddressField, suggestedNoteSlug, useAuthorOrigin, useNoteAddressStatus } from "@/components/note-address-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { copyText } from "@/lib/clipboard"
import { writeFitsRead } from "@/lib/permissions"
import { readerCoverSource } from "@/lib/reader-assets"
import type { NotePatch } from "@/lib/server/store"
import { ItemSharing } from "./item-sharing"
import { isShareSlug } from "@/lib/slug"
import type { Access, PublicationCommentAudience, ShareView } from "@/lib/types"
import { cn } from "@/lib/utils"

export type NoteSettings = {
  shareSlug: string | null
  shareView: ShareView
  readPermission: Access
  writePermission: Access
  commentsEnabled: boolean
  published: boolean
  publicationSlug: string | null
  publicationDescription: string
  publicationCover: string | null
  publicationTopics: string[]
  publicationCommentsEnabled: boolean
  publicationTitle: string
  publicationIndexable: boolean
  publicationShowAuthor: boolean
  publicationShowTopics: boolean
  publicationCommentAudience: PublicationCommentAudience
  publicPath: string | null
  workspaceNotePath: string | null
}

export type NoteSettingsPatch = Pick<NotePatch, "share" | "publication">

type PanelProps = {
  title: string
  noteId: string
  active: boolean
  busy: "save" | "upload" | null
  setBusy: (busy: "save" | "upload" | null) => void
  settings: NoteSettings
  save: (patch: NoteSettingsPatch) => Promise<NoteSettings>
}

const accessOptions: Access[] = ["owner", "workspace", "link"]
const viewLabels: Record<ShareView, string> = { edit: "Edit", view: "View", book: "Book", slide: "Slides" }
const readLabels: Record<Access, string> = {
  owner: "Note managers",
  workspace: "Workspace members",
  link: "Anyone with the link",
}
const writeLabels: Record<Access, string> = {
  ...readLabels,
  link: "Anyone signed in with the link",
}

export const noteSharePath = (slug: string) => `/s/${encodeURIComponent(slug)}`

const errorMessage = (cause: unknown, fallback: string) => cause instanceof Error ? cause.message : fallback

const copyNoteLink = async (path: string) => {
  const copied = await copyText(`${window.location.origin}${path}`)
  if (copied) toast.success("Link copied.")
  else toast.error("Could not copy the link.")
}

const SavedLink = ({ path, disabled, showAddress = false }: { path: string; disabled?: boolean; showAddress?: boolean }) => {
  const origin = useAuthorOrigin()
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {showAddress ? <span className="min-w-0 basis-full text-xs break-all text-muted-foreground sm:flex-1">{origin}{path}</span> : null}
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => void copyNoteLink(path)}>Copy link</Button>
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        nativeButton={false}
        render={<a href={disabled ? undefined : path} target="_blank" rel="noopener noreferrer" />}
      >
        {showAddress ? "Open page" : "Preview link"}
      </Button>
    </div>
  )
}

const PanelFooter = ({ children }: { children: React.ReactNode }) => (
  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-popover px-4 py-3 sm:px-6">
    {children}
  </div>
)

const SectionHeading = ({ title, description }: { title: string; description?: string }) => (
  <div className="grid gap-1">
    <h3 className="text-sm font-semibold">{title}</h3>
    {description ? <p className="text-xs leading-relaxed text-muted-foreground">{description}</p> : null}
  </div>
)

const AdvancedSettings = ({ title, description, children }: { title: string; description: string; children: React.ReactNode }) => (
  <details className="group/advanced rounded-lg border bg-background/40 open:bg-background">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-3 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
      <span className="grid gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </span>
      <HugeiconsIcon icon={ArrowDown01Icon} className="size-4 shrink-0 text-muted-foreground group-open/advanced:rotate-180" aria-hidden="true" />
    </summary>
    <div className="grid divide-y border-t px-3">{children}</div>
  </details>
)

const ToggleSetting = ({ label, description, checked, onChange, disabled }: {
  label: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) => (
  <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
    <span className="grid gap-0.5">
      <span className="font-medium">{label}</span>
      <span className="text-xs leading-relaxed text-muted-foreground">{description}</span>
    </span>
    <Switch className="shrink-0" checked={checked} onCheckedChange={onChange} disabled={disabled} />
  </label>
)

const ConfirmRemoval = ({
  label,
  children,
  pending,
  onCancel,
  onConfirm,
}: {
  label: string
  children: React.ReactNode
  pending: boolean
  onCancel: () => void
  onConfirm: () => void
}) => {
  const descriptionId = React.useId()
  const cancel = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => { cancel.current?.focus() }, [])
  return (
    <div
      role="group"
      aria-label={`${label} confirmation`}
      aria-describedby={descriptionId}
      className="grid gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3"
    >
      <p id={descriptionId}>{children}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button ref={cancel} variant="outline" size="sm" disabled={pending} onClick={onCancel}>Cancel</Button>
        <Button variant="destructive" size="sm" disabled={pending} onClick={onConfirm}>
          {pending ? "Saving..." : label}
        </Button>
      </div>
    </div>
  )
}

const viewItems = (Object.entries(viewLabels) as [ShareView, string][]).map(
  ([value, label]) => ({ value, label: `Open in ${label}` }),
)
const readItems = accessOptions.map((value) => ({
  value,
  label: readLabels[value],
}))

const shareDraft = (settings: NoteSettings) => ({
  slug: settings.shareSlug ?? "",
  view: settings.shareView,
  read: settings.readPermission,
  write: writeFitsRead(settings.writePermission, settings.readPermission)
    ? settings.writePermission
    : settings.readPermission,
  commentsEnabled: settings.commentsEnabled,
})

const SharePanel = ({ title, settings, save, noteId, active, busy, setBusy }: PanelProps) => {
  const [draft, setDraft] = React.useState(() => shareDraft(settings))
  const [error, setError] = React.useState<string | null>(null)
  const [confirm, setConfirm] = React.useState(false)
  const disableLinkButton = React.useRef<HTMLButtonElement>(null)
  const id = React.useId()
  const slug = normalizeAddress(draft.slug)
  const activePath = settings.shareSlug ? noteSharePath(settings.shareSlug) : null
  const addressStatus = useNoteAddressStatus(noteId, "share", slug, active)
  const pending = busy !== null
  const unchanged = (settings.shareSlug ?? "") === slug && settings.shareView === draft.view &&
    settings.readPermission === draft.read && settings.writePermission === draft.write &&
    settings.commentsEnabled === draft.commentsEnabled

  const submit = async (disable: boolean) => {
    if (pending) return
    if (!disable && (slug || activePath) && !isShareSlug(slug)) {
      setError(activePath && !slug ? "Use Disable link to turn off the current URL." : "Enter a valid share address.")
      return
    }
    if (!disable && addressStatus === "taken") return
    setBusy("save")
    setError(null)
    try {
      const saved = await save({
        share: disable
          ? {
              slug: null,
              view: settings.shareView,
              read: settings.readPermission,
              write: settings.writePermission,
              commentsEnabled: settings.commentsEnabled,
            }
          : { ...draft, slug: slug || null },
      })
      setDraft({ ...shareDraft(saved), slug: saved.shareSlug ?? "" })
      setConfirm(false)
      toast(disable ? "Share link disabled." : "Sharing saved.")
    } catch (cause) {
      setError(errorMessage(cause, "Could not save sharing."))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
        <ItemSharing kind="note" id={noteId} replaceLegacy={activePath?async()=>{
          const saved=await save({share:{slug:null,view:settings.shareView,read:settings.readPermission==="link"?"workspace":settings.readPermission,write:settings.writePermission==="link"?"workspace":settings.writePermission,commentsEnabled:settings.commentsEnabled}})
          setDraft(shareDraft(saved))
        }:undefined}/>
        <details className="mt-5 border-t pt-4">
        <summary className="mb-4 cursor-pointer text-sm font-medium">Workspace permissions and custom address</summary>
        <fieldset className="grid min-w-0 gap-5" disabled={pending || confirm}>
          <section aria-label="Sharing link" className="grid gap-3">
            <SectionHeading title="Custom address" description="Custom addresses require sign-in for editing." />
            <NoteAddressField id={`${id}-address`} title={title} value={draft.slug} prefix="/s/" status={addressStatus} onChange={(slug) => setDraft({ ...draft, slug })} />
            <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Select<ShareView>
              items={viewItems}
              value={draft.view}
              disabled={pending || confirm}
              onValueChange={(value) => {
                if (value) setDraft({ ...draft, view: value })
              }}
            >
              <SelectTrigger id={`${id}-view`} aria-label="Link opens in" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {viewItems.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activePath ? <SavedLink path={activePath} disabled={pending || confirm} /> : null}
            </div>
            {!activePath && !slug ? <p className="text-xs text-muted-foreground">Leave the address blank to save access settings without turning on a link.</p> : null}
            {activePath && slug && slug !== settings.shareSlug ? <p className="text-xs text-muted-foreground">Saving this address will disable the previous link.</p> : null}
          </section>
          <section aria-label="Note permissions" className="grid gap-3 border-t pt-5">
            <SectionHeading title="Note permissions" />
            <div className="grid grid-cols-[minmax(4rem,1fr)_minmax(0,2fr)] items-center gap-3">
              <Label htmlFor={`${id}-read`}>Read</Label>
              <Select<Access>
                items={readItems}
                value={draft.read}
                disabled={pending || confirm}
                onValueChange={(value) => {
                  if (!value) return
                  setDraft({
                    ...draft,
                    read: value,
                    write: writeFitsRead(draft.write, value) ? draft.write : value,
                  })
                }}
              >
                <SelectTrigger id={`${id}-read`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {readItems.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Label htmlFor={`${id}-write`}>Write</Label>
              <Select<Access>
                items={accessOptions
                  .filter((scope) => writeFitsRead(scope, draft.read))
                  .map((value) => ({ value, label: writeLabels[value] }))}
                value={draft.write}
                disabled={pending || confirm}
                onValueChange={(value) => {
                  if (value) setDraft({ ...draft, write: value })
                }}
              >
                <SelectTrigger id={`${id}-write`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {accessOptions
                    .filter((scope) => writeFitsRead(scope, draft.read))
                    .map((value) => (
                      <SelectItem key={value} value={value}>
                        {writeLabels[value]}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {draft.read === "owner" ? "Private to the author and workspace owners and admins." :
                draft.read === "workspace" ? "Workspace members can read this note." : "Anyone with the saved link can read this note."}
              {" "}Direct shares and folder access still apply. The custom address requires sign-in and Edit mode for editing.
            </p>
          </section>
          <AdvancedSettings title="Engagement" description={draft.commentsEnabled ? "Comments are on for the share link" : "Comments are off for the share link"}>
            <ToggleSetting
              label="Allow comments"
              description="Signed-in readers can post in the share discussion."
              checked={draft.commentsEnabled}
              disabled={pending || confirm}
              onChange={(commentsEnabled) => setDraft({ ...draft, commentsEnabled })}
            />
          </AdvancedSettings>
        </fieldset>
        {confirm ? (
          <div className="mt-4"><ConfirmRemoval label="Disable link" pending={pending} onCancel={() => { setConfirm(false); disableLinkButton.current?.focus() }} onConfirm={() => void submit(true)}>
            The saved link will stop working. Workspace access and any public page stay as they are.
          </ConfirmRemoval></div>
        ) : null}
        {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
      <PanelFooter>
        {activePath ? <Button ref={disableLinkButton} variant="ghost" disabled={pending} onClick={() => setConfirm(true)}>Disable link</Button> : <span />}
        {activePath && unchanged ? (
          <Button disabled={pending || confirm} onClick={() => void copyNoteLink(activePath)}>
            <HugeiconsIcon icon={Link01Icon} aria-hidden="true" /> Copy share link
          </Button>
        ) : (
          <Button disabled={pending || confirm || addressStatus === "taken" || addressStatus === "invalid" || unchanged} onClick={() => void submit(false)}>
            {pending ? "Saving…" : activePath ? "Save sharing" : slug ? "Enable link" : "Save access"}
          </Button>
        )}
      </PanelFooter>
      </details></div>
    </>
  )
}

const publicationDraft = (settings: NoteSettings, title: string) => ({
  slug: settings.publicationSlug ?? suggestedNoteSlug(title),
  title: settings.publicationTitle,
  description: settings.publicationDescription,
  topics: settings.publicationTopics,
  coverPath: settings.publicationCover,
  commentsEnabled: settings.publicationCommentsEnabled,
  commentAudience: settings.publicationCommentAudience,
  indexable: settings.publicationIndexable,
  showAuthor: settings.publicationShowAuthor,
  showTopics: settings.publicationShowTopics,
})

const topicList = (topics: string[], input: string) => [...new Set([
  ...topics,
  ...input.split(",").map((topic) => topic.trim().toLowerCase().slice(0, 40)).filter(Boolean),
])].slice(0, 20)

const audienceLabels: Record<PublicationCommentAudience, string> = {
  "signed-in": "Any signed-in reader",
  workspace: "Workspace members",
  managers: "Note managers",
}
const audienceItems = (
  Object.entries(audienceLabels) as [PublicationCommentAudience, string][]
).map(([value, label]) => ({ value, label }))

const PublicationPreview = ({
  draft, title, cover, path, authorName,
}: {
  draft: ReturnType<typeof publicationDraft>
  title: string
  cover?: string
  path: string
  authorName?: string
}) => {
  const [mode, setMode] = React.useState<"page" | "social">("social")
  const origin = useAuthorOrigin()
  return (
    <aside aria-label="Private preview" className="grid min-w-0 content-start gap-3 md:sticky md:top-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading title="Preview" />
        <div role="group" aria-label="Preview format" className="flex rounded-lg border bg-muted/40 p-0.5">
          {(["social", "page"] as const).map((value) => (
            <Button key={value} size="xs" variant={mode === value ? "outline" : "ghost"} aria-pressed={mode === value} onClick={() => setMode(value)}>
              {value === "social" ? "Social card" : "Page header"}
            </Button>
          ))}
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {cover ? (
          // Uploaded covers use their original permission-scoped URL.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" referrerPolicy="no-referrer" className="aspect-[1.91] w-full border-b object-cover" />
        ) : null}
        <div className={cn("grid gap-1.5 p-4", mode === "page" && "sm:p-5")}>
          <p className="text-xs break-all text-muted-foreground">
            {mode === "social" ? `${origin}${path}` : "Published note"}
          </p>
          <p className={cn("font-semibold break-words", mode === "page" ? "text-xl tracking-tight" : "text-base")}>{title}</p>
          {mode === "page" && draft.showAuthor && authorName ? (
            <p className="text-xs wrap-anywhere text-muted-foreground">By {authorName}</p>
          ) : null}
          <p className="line-clamp-3 text-sm break-words text-muted-foreground">
            {draft.description || (mode === "social" ? `${title} is published with Backtick.` : "No description")}
          </p>
          {mode === "page" && draft.showTopics && draft.topics.length ? (
            <div className="flex flex-wrap gap-1 pt-1">
              {draft.topics.map((topic) => <span key={topic} className="max-w-full rounded-full border bg-muted px-2 py-0.5 text-xs break-all">{topic}</span>)}
            </div>
          ) : null}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">Only you can see this preview. It updates as you make changes.</p>
    </aside>
  )
}

type PublishPanelProps = PanelProps & {
  publicationPrefix: string
  pathForSlug: (slug: string) => string | null
  uploadCover: (file: File) => Promise<string>
  imageUploadLimitMb: number
  assetQuery?: string
  uploadOrigin?: string
  authorName?: string
}

const PublishPanel = ({
  title,
  settings,
  save,
  noteId,
  active,
  busy,
  setBusy,
  publicationPrefix,
  pathForSlug,
  uploadCover,
  imageUploadLimitMb,
  assetQuery,
  uploadOrigin,
  authorName,
}: PublishPanelProps) => {
  const [draft, setDraft] = React.useState(() => publicationDraft(settings, title))
  const [topicDraft, setTopicDraft] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [confirm, setConfirm] = React.useState(false)
  const coverInput = React.useRef<HTMLInputElement>(null)
  const unpublishButton = React.useRef<HTMLButtonElement>(null)
  const id = React.useId()
  const slug = normalizeAddress(draft.slug)
  const addressStatus = useNoteAddressStatus(noteId, "publication", slug, active)
  const draftPath = isShareSlug(slug) ? pathForSlug(slug) ?? `${publicationPrefix}${slug}` : publicationPrefix
  const activePath = settings.published ? settings.publicPath : null
  const topics = topicList(draft.topics, topicDraft)
  const publicTitle = draft.title.trim() || title
  const coverSrc = readerCoverSource(draft.coverPath, assetQuery ?? "", uploadOrigin)
  const locked = Boolean(busy) || confirm

  const submit = async (action: "draft" | "published" | "unpublish") => {
    if (busy) return
    if (action !== "unpublish" && (slug || action === "published") && !isShareSlug(slug)) {
      setError("Enter a valid public address.")
      return
    }
    if (action === "published" && addressStatus === "taken") return
    setBusy("save")
    setError(null)
    try {
      const saved = await save({
        publication: action === "unpublish"
          ? {
              status: "draft",
              slug: settings.publicationSlug ?? "",
              description: settings.publicationDescription,
              topics: settings.publicationTopics,
              coverPath: settings.publicationCover,
              commentsEnabled: settings.publicationCommentsEnabled,
            }
          : { ...draft, status: action, slug, topics },
      })
      setDraft(publicationDraft(saved, title))
      setTopicDraft("")
      setConfirm(false)
      toast(action === "unpublish" ? "Unpublished." : action === "draft" ? "Draft saved." : "Publication saved.")
    } catch (cause) {
      setError(errorMessage(cause, "Could not update publication."))
    } finally {
      setBusy(null)
    }
  }

  const onUpload = async (file: File | undefined) => {
    if (!file || busy) return
    setBusy("upload")
    setError(null)
    try {
      const coverPath = await uploadCover(file)
      setDraft((current) => ({ ...current, coverPath }))
    } catch (cause) {
      setError(errorMessage(cause, "The cover was not uploaded."))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-6">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-start lg:gap-8">
          <div className="grid min-w-0 gap-5">
            <div className="grid gap-2 rounded-lg border bg-muted/35 px-3 py-3">
              <p className="flex items-center gap-2 font-semibold">
                <HugeiconsIcon icon={Globe02Icon} className={cn("size-4", activePath ? "text-brand-accent" : "text-muted-foreground")} aria-hidden="true" />
                {activePath ? "Live on the web" : settings.published ? "Folder site offline" : "Not published"}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {settings.published && !activePath
                  ? "This page will be available when its folder site is back online."
                  : "Anyone can read a published page. Saved note edits appear there automatically."}
              </p>
              {activePath ? <SavedLink path={activePath} disabled={locked} showAddress /> : null}
            </div>
            <fieldset className="grid min-w-0 gap-4" disabled={locked}>
              <section aria-label="Public page details" className="grid gap-3">
                <SectionHeading title="Page details" description="Set how this note appears on the web. These details don’t rename the workspace note." />
                <NoteAddressField id={`${id}-address`} title={title} value={draft.slug} prefix={publicationPrefix} status={addressStatus} onChange={(slug) => setDraft({ ...draft, slug })} />
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-title`}>Public title</Label>
                  <Input id={`${id}-title`} value={draft.title} placeholder={title} maxLength={200} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-description`}>Description</Label>
                  <Textarea id={`${id}-description`} value={draft.description} maxLength={300} placeholder="Summarize what readers will find here." onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-topics`}>Topics</Label>
                  <Input
                    id={`${id}-topics`}
                    aria-describedby={`${id}-topic-help`}
                    value={topicDraft}
                    maxLength={820}
                    placeholder="Add a topic"
                    onChange={(event) => setTopicDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if ((event.key === "Enter" || event.key === ",") && !event.nativeEvent.isComposing && topicDraft.trim()) {
                        event.preventDefault()
                        setDraft({ ...draft, topics })
                        setTopicDraft("")
                      }
                    }}
                    onBlur={() => {
                      if (!topicDraft.trim()) return
                      setDraft((current) => ({ ...current, topics: topicList(current.topics, topicDraft) }))
                      setTopicDraft("")
                    }}
                  />
                  <p id={`${id}-topic-help`} className="text-xs text-muted-foreground">Press Enter or use commas to add topics, up to 20.</p>
                  {draft.topics.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {draft.topics.map((topic) => (
                        <li key={topic} className="flex max-w-full items-center gap-1 rounded-full border bg-muted ps-2 text-xs">
                          <span className="break-all">{topic}</span>
                          <Button variant="ghost" size="icon-xs" className="rounded-full" aria-label={`Remove ${topic}`} onClick={() => setDraft((current) => ({ ...current, topics: current.topics.filter((value) => value !== topic) }))}>
                            <HugeiconsIcon icon={Cancel01Icon} className="size-3" aria-hidden="true" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-cover`}>Cover image</Label>
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2.5">
                    <input
                      ref={coverInput}
                      id={`${id}-cover`}
                      type="file"
                      className="hidden"
                      accept="image/png,image/jpeg,image/gif,image/webp"
                      onChange={(event) => {
                        void onUpload(event.target.files?.[0])
                        event.target.value = ""
                      }}
                    />
                    <Button variant="outline" size="sm" onClick={() => coverInput.current?.click()}>
                      <HugeiconsIcon icon={Image01Icon} aria-hidden="true" /> {draft.coverPath ? "Replace image" : "Upload image"}
                    </Button>
                    {draft.coverPath ? <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, coverPath: null })}>Remove cover</Button> : null}
                    <span className="text-xs text-muted-foreground">{busy === "upload" ? "Uploading…" : `Up to ${imageUploadLimitMb} MB`}</span>
                  </div>
                </div>
              </section>
              <AdvancedSettings title="Advanced settings" description="Search visibility, page presentation, and commenting">
                <ToggleSetting label="Allow search indexing" description="Turning this off does not make the URL private." checked={draft.indexable} disabled={locked} onChange={(indexable) => setDraft({ ...draft, indexable })} />
                <ToggleSetting label="Show author" description="Include the note author on the page and in its metadata." checked={draft.showAuthor} disabled={locked} onChange={(showAuthor) => setDraft({ ...draft, showAuthor })} />
                <ToggleSetting label="Show topics" description="Display topic labels on the public page." checked={draft.showTopics} disabled={locked} onChange={(showTopics) => setDraft({ ...draft, showTopics })} />
                <div>
                  <ToggleSetting label="Allow comments" description="Public discussion is separate from the share discussion." checked={draft.commentsEnabled} disabled={locked} onChange={(commentsEnabled) => setDraft({ ...draft, commentsEnabled })} />
                  {draft.commentsEnabled ? (
                    <div className="grid gap-1.5 pb-3">
                      <Label htmlFor={`${id}-audience`}>Who can post comments</Label>
                      <Select<PublicationCommentAudience>
                        items={audienceItems}
                        value={draft.commentAudience}
                        disabled={locked}
                        onValueChange={(value) => {
                          if (value) setDraft({ ...draft, commentAudience: value })
                        }}
                      >
                        <SelectTrigger id={`${id}-audience`} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent alignItemWithTrigger={false}>
                          {audienceItems.map(({ value, label }) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                </div>
              </AdvancedSettings>
            </fieldset>
            {confirm ? (
              <ConfirmRemoval label="Unpublish" pending={busy === "save"} onCancel={() => { setConfirm(false); unpublishButton.current?.focus() }} onConfirm={() => void submit("unpublish")}>
                The public page will stop working. Your note and any separate share link will remain.
              </ConfirmRemoval>
            ) : null}
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          </div>
          <PublicationPreview draft={draft} cover={coverSrc} title={publicTitle} path={draftPath} authorName={authorName} />
        </div>
      </div>
      <PanelFooter>
        {settings.published
          ? <Button ref={unpublishButton} variant="ghost" disabled={Boolean(busy)} onClick={() => setConfirm(true)}>Unpublish</Button>
          : <Button variant="outline" disabled={locked || addressStatus === "invalid"} onClick={() => void submit("draft")}>Save draft</Button>}
        <Button disabled={locked || !isShareSlug(slug) || addressStatus === "taken"} onClick={() => void submit("published")}>
          {busy === "save" ? "Saving…" : settings.published ? "Save publication" : "Publish"}
        </Button>
      </PanelFooter>
    </>
  )
}

export type NoteAuthorTab = "share" | "publish"

export const NoteAuthorDialog = ({
  tab, onTabChange, close, ...props
}: Omit<PublishPanelProps, "active" | "busy" | "setBusy"> & {
  tab: NoteAuthorTab
  onTabChange: (tab: NoteAuthorTab) => void
  close: () => void
}) => {
  const [busy, setBusy] = React.useState<PanelProps["busy"]>(null)
  const publishing = tab === "publish"
  const shareTab = React.useRef<HTMLButtonElement>(null)
  const publishTab = React.useRef<HTMLButtonElement>(null)

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) close() }}>
      <DialogContent
        className={cn(
          "flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)]",
          publishing ? "sm:w-[calc(100%-2rem)] sm:max-w-5xl" : "sm:max-w-lg",
        )}
        initialFocus={publishing ? publishTab : shareTab}
        showCloseButton={!busy}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Share and publish note</DialogTitle>
          <DialogDescription>Manage the share link and public page for {props.title}.</DialogDescription>
        </DialogHeader>
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (!busy && (value === "share" || value === "publish")) onTabChange(value)
          }}
          className="min-h-0 gap-0"
        >
          <div className="shrink-0 border-b px-4 pe-12 sm:px-6 sm:pe-14">
            <TabsList aria-label="Sharing and publishing" variant="line" className="gap-2 p-0 group-data-horizontal/tabs:h-12">
              <TabsTrigger ref={shareTab} value="share" disabled={Boolean(busy) && publishing} className="px-3 after:bottom-0!">Share</TabsTrigger>
              <TabsTrigger ref={publishTab} value="publish" disabled={Boolean(busy) && !publishing} className="px-3 after:bottom-0!">Publish</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="share" keepMounted className="settings-fields flex min-h-0 flex-col [&[hidden]]:hidden">
            <SharePanel {...props} active={!publishing} busy={busy} setBusy={setBusy} />
          </TabsContent>
          <TabsContent value="publish" keepMounted className="settings-fields flex min-h-0 flex-col [&[hidden]]:hidden">
            <PublishPanel {...props} active={publishing} busy={busy} setBusy={setBusy} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
