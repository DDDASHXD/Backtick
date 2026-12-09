"use client"

import { autocompletion, completionKeymap } from "@codemirror/autocomplete"
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
  redo,
  undo,
} from "@codemirror/commands"
import { markdown } from "@codemirror/lang-markdown"
import {
  bracketMatching,
  indentOnInput,
} from "@codemirror/language"
import { languages } from "@codemirror/language-data"
import { yamlFrontmatter } from "@codemirror/lang-yaml"
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search"
import { Compartment, EditorSelection, EditorState, Transaction } from "@codemirror/state"
import {
  drawSelection,
  EditorView,
  keymap,
  placeholder,
} from "@codemirror/view"
import {
  Cancel01Icon,
  Copy01Icon,
  Edit02Icon,
  Layout2ColumnIcon,
  MoreHorizontalIcon,
  Share01Icon,
  Tag01Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "next/navigation"
import { getDocumentTheme, useDocumentTheme } from "@/lib/document-theme"
import * as React from "react"
import { toast } from "sonner"

import { actions } from "@/lib/actions"
import { editorShortcut } from "@/lib/actions/shortcuts"
import { localCollabProvider } from "@/lib/collab/provider"
import { editorSourceStyle } from "@/lib/editor-appearance"
import { registerNoteUi, setEditorBridge } from "@/lib/editor-bridge"
import { beginImageDrop, finishImageDrop, imageDropHandlers, imageDropPositions } from "@/lib/editor-image-drop"
import { editorWritingTheme, richEditorExtensions, sourceEditorExtensions } from "@/lib/editor-extensions"
import { linkedEditors, type EditorPane } from "@/lib/linked-editors"
import { noteTitleFromMarkdown, untitledNoteTitle } from "@/lib/note-title"
import { canonicalNotePublicPath, publicationSite, publicFolderPath } from "@/lib/paths"
import { defaultPersonalAppearance, type PersonalAppearance } from "@/lib/personal-appearance"
import { hasQuickNoteText } from "@/lib/quick-note"
import { richMarkdown } from "@/lib/rich-markdown"
import { safeNextPath } from "@/lib/slug"
import { connectSplitScroll } from "@/lib/split-scroll"
import type { Access, FolderRecord, PublicationCommentAudience, ShareView } from "@/lib/types"
import { cn } from "@/lib/utils"
import { editorViewLabels, isEditingView, type ViewMode } from "@/lib/view-mode"
import { useOptionalPersonalAppearance } from "@/components/app-appearance"
import { FolderTrail } from "@/components/folder-trail"
import { MarkdownView } from "@/components/markdown-view"
import {
  NoteAuthorDialog,
  noteSharePath,
  type NoteAuthorTab,
  type NoteSettings,
  type NoteSettingsPatch,
} from "@/components/note-author-dialogs"
import { NotePanes } from "@/components/note-panes"
import { SlideView } from "@/components/slide-view"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

const desktopQuery = "(min-width: 48rem)"
const subscribeDesktop = (onChange: () => void) => {
  const media = window.matchMedia(desktopQuery)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}
const getDesktop = () => window.matchMedia(desktopQuery).matches

const settingsCompartment = new Compartment()
const richSettingsCompartment = new Compartment()
const richLanguageCompartment = new Compartment()

const actionKeymap = [actions.file.save, ...Object.values(actions.edit)].flatMap((action) =>
  (action.shortcut ?? []).flatMap((binding) => {
    const key = editorShortcut(binding)
    if (!key) return []
    return [{
      key,
      preventDefault: true,
      run: () => {
        if (!action.enabled()) return false
        void action()
        return true
      },
    }]
  })
)

const NoteTags = ({
  tags,
  draft,
  onDraft,
  onAdd,
  onRemove,
  inWorkspaceHeader,
}: {
  tags: string[]
  draft: string
  onDraft: (value: string) => void
  onAdd: () => void
  onRemove: (tag: string) => void
  inWorkspaceHeader: boolean
}) => (
  <Popover>
    <PopoverTrigger
      render={
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            "min-w-0 gap-1.5 rounded-full px-2.5",
            inWorkspaceHeader
              ? cn("bg-sidebar-accent px-2", tags.length ? "text-foreground" : "text-muted-foreground")
              : tags.length ? "bg-workspace-chip text-foreground" : "bg-workspace-tile text-muted-foreground"
          )}
        />
      }
      aria-label={tags.length ? `Tags (${tags.length})` : "Tags"}
      title="Tags"
    >
      <HugeiconsIcon icon={Tag01Icon} />
      {tags.length > 0 && inWorkspaceHeader ? (
        <span className="text-xs tabular-nums">{tags.length}</span>
      ) : tags.length > 0 ? (
        <>
          <span className="text-xs tabular-nums @sm:hidden">{tags.length}</span>
          <span className="hidden max-w-24 truncate text-xs @sm:inline">{tags[0]}</span>
          {tags.length > 1 ? (
            <span className="hidden text-[11px] tabular-nums text-muted-foreground @sm:inline">+{tags.length - 1}</span>
          ) : null}
        </>
      ) : null}
    </PopoverTrigger>
    <PopoverContent align="end" className="max-w-[calc(100vw-2rem)] p-3">
      <PopoverTitle>Tags</PopoverTitle>
      {tags.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li key={tag} className="min-w-0">
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                title={`Remove tag ${tag}`}
                onClick={() => onRemove(tag)}
                className="flex max-w-full items-center gap-1 rounded-full bg-workspace-chip px-2 py-1 text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="truncate">{tag}</span>
                <HugeiconsIcon icon={Cancel01Icon} className="size-3 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          onAdd()
        }}
      >
        <Input
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          placeholder="Add a tag"
          aria-label="Add a tag"
          className="h-7 min-w-0"
        />
        <Button type="submit" size="sm" disabled={!draft.trim()}>Add</Button>
      </form>
    </PopoverContent>
  </Popover>
)

const primaryViews = [
  { action: actions.view.editor, mode: "editor", icon: Edit02Icon },
  { action: actions.view.split, mode: "split", icon: Layout2ColumnIcon },
  { action: actions.view.preview, mode: "preview", icon: ViewIcon },
] as const

const overflowViews = [
  { action: actions.view.book, mode: "book" },
  { action: actions.view.slide, mode: "slide" },
] as const

type NoteEdits = { content: string; title: string | undefined; tags: string[] }
type SaveResponse = { revision: number; tags?: string[] } & Partial<NoteSettings>

class RevisionConflict extends Error {}

const readSaveResponse = async (response: Response) => {
  const data = (await response.json().catch(() => null)) as (SaveResponse & { error?: string }) | null
  if (response.status === 409) {
    throw new RevisionConflict(data?.error ?? "This note changed somewhere else.")
  }
  if (!response.ok || !data || !Number.isInteger(data.revision)) {
    throw new Error(data?.error ?? "Could not save the note. Try again.")
  }
  return data
}

const hasSettings = (data: SaveResponse): data is SaveResponse & NoteSettings =>
  data.shareSlug !== undefined && data.publicPath !== undefined && data.workspaceNotePath !== undefined

const noteHeaders = (shareContext?: string): HeadersInit => ({
  "content-type": "application/json",
  ...(shareContext ? { "x-whackmd-share": shareContext } : {}),
})

export const NoteEditor = ({
  noteId,
  initialTitle,
  initialAutoTitle,
  initialContent,
  initialTags,
  initialRevision,
  shareSlug,
  shareView,
  readPermission,
  writePermission,
  commentsEnabled,
  published,
  publicationSlug,
  publicationDescription,
  publicationCover,
  publicationTopics,
  publicationCommentsEnabled = false,
  publicationTitle = "",
  publicationIndexable = true,
  publicationShowAuthor = true,
  publicationShowTopics = true,
  publicationCommentAudience = "signed-in",
  authorName,
  publicPath,
  shareContext,
  uploadOrigin,
  imageUploadLimitMb,
  sharedEditorPreferences,
  folders,
  folderId,
  quickNote,
  initialAuthorTab,
  canManage: canManageSavedNote,
  workspace,
}: {
  noteId: string
  initialTitle: string
  initialAutoTitle: boolean
  initialContent: string
  initialTags: string[]
  initialRevision: number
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
  publicationCommentsEnabled?: boolean
  publicationTitle?: string
  publicationIndexable?: boolean
  publicationShowAuthor?: boolean
  publicationShowTopics?: boolean
  publicationCommentAudience?: PublicationCommentAudience
  authorName?: string
  publicPath?: string | null
  shareContext?: string
  uploadOrigin?: string
  imageUploadLimitMb: number
  sharedEditorPreferences?: PersonalAppearance
  folders: FolderRecord[]
  folderId: string | null
  quickNote?: boolean
  initialAuthorTab?: NoteAuthorTab
  canManage: boolean
  workspace?: { slug: string; name: string }
}) => {
  const sourceHost = React.useRef<HTMLDivElement>(null)
  const richHost = React.useRef<HTMLDivElement>(null)
  const sourceView = React.useRef<EditorView | null>(null)
  const richView = React.useRef<EditorView | null>(null)
  const lastActivePane = React.useRef<EditorPane>("source")
  const splitScroll = React.useRef<ReturnType<typeof connectSplitScroll> | null>(null)
  const imageInput = React.useRef<HTMLInputElement>(null)
  const imagePickerView = React.useRef<EditorView | null>(null)
  const resolvedTheme = useDocumentTheme()
  const desktop = React.useSyncExternalStore(subscribeDesktop, getDesktop, () => true)
  const accountPreferences = useOptionalPersonalAppearance()?.preferences
  const {
    defaultDesktopEditorView,
    defaultMobileEditorView,
    textSize,
    editorTheme,
    editorFontSize,
    editorLineNumbers,
    editorLineWrap,
    editorHighlightActiveLine,
    editorSpellcheck,
  } = accountPreferences ?? sharedEditorPreferences ?? defaultPersonalAppearance
  const defaultEditorView = desktop ? defaultDesktopEditorView : defaultMobileEditorView
  // Both note routes key the editor by note ID, so a manual view change only lasts until the note closes.
  const [selectedMode, setViewMode] = React.useState<ViewMode>()
  const mode = selectedMode ?? defaultEditorView
  const modeRef = React.useRef(mode)
  React.useLayoutEffect(() => {
    modeRef.current = mode
  }, [mode])

  const appEditorTheme = editorTheme === "app" ? resolvedTheme : undefined
  const matchedTextSize = editorFontSize === "app" ? textSize : undefined
  const editorOptions = React.useMemo(
    () => ({ editorTheme, editorLineNumbers, editorLineWrap, editorHighlightActiveLine, editorSpellcheck }),
    [editorTheme, editorLineNumbers, editorLineWrap, editorHighlightActiveLine, editorSpellcheck]
  )
  const currentEditorExtensions = React.useEffectEvent(() =>
    sourceEditorExtensions(editorOptions, appEditorTheme ?? getDocumentTheme())
  )
  const currentRichSettings = React.useEffectEvent(() => richEditorExtensions(editorOptions))
  const activePane = React.useCallback((): EditorPane => {
    const mode = modeRef.current
    return mode === "preview" ? "rich" : mode === "editor" ? "source" : lastActivePane.current
  }, [])
  const activeEditor = React.useCallback(
    () => activePane() === "rich" ? richView.current : sourceView.current,
    [activePane]
  )
  const isEditorMounted = React.useCallback(
    (view: EditorView) => view === richView.current || view === sourceView.current,
    []
  )
  const { refresh, replace } = useRouter()
  const workspaceSlug = workspace?.slug
  const initialManualTitle = initialAutoTitle ? undefined : initialTitle
  const [manualTitle, setManualTitle] = React.useState(initialManualTitle)
  const [content, setContent] = React.useState(initialContent)
  const title = React.useMemo(
    () => manualTitle ?? noteTitleFromMarkdown(content),
    [content, manualTitle]
  )
  const [tags, setTags] = React.useState(initialTags)
  const [tagDraft, setTagDraft] = React.useState("")
  const [persisted, setPersisted] = React.useState(initialRevision > 0)
  const [status, setStatus] = React.useState(initialRevision > 0 ? "Saved" : "Draft")
  const [authorDialog, setAuthorDialog] = React.useState<NoteAuthorTab | null>(initialAuthorTab ?? null)
  const [savedSettings, setSavedSettings] = React.useState<NoteSettings | null>(null)
  const previousMode = React.useRef(mode)
  const revisionRef = React.useRef(initialRevision)
  const shareContextRef = React.useRef(shareContext)
  const contentRef = React.useRef(initialContent)
  const manualTitleRef = React.useRef(initialManualTitle)
  const tagsRef = React.useRef(initialTags)
  const lastSaved = React.useRef<NoteEdits>({
    content: initialContent,
    title: initialManualTitle,
    tags: initialTags,
  })
  const pendingCreation = React.useRef<NoteEdits | null>(null)
  const saveQueue = React.useRef<Promise<void>>(Promise.resolve())
  const saving = React.useRef<Promise<number> | null>(null)
  const imageUploads = React.useRef(new Set<Promise<void>>())
  const timer = React.useRef<number | null>(null)
  const canManage = canManageSavedNote && persisted
  const settings = savedSettings ?? {
    shareSlug,
    shareView,
    readPermission,
    writePermission,
    commentsEnabled,
    published,
    publicationSlug,
    publicationDescription,
    publicationCover,
    publicationTopics,
    publicationCommentsEnabled,
    publicationTitle,
    publicationIndexable,
    publicationShowAuthor,
    publicationShowTopics,
    publicationCommentAudience,
    publicPath: publicPath === undefined ? canonicalNotePublicPath(folders, { id: noteId, folderId, published, publicationSlug }) : publicPath,
    workspaceNotePath: workspaceSlug ? `/w/${workspaceSlug}/note/${noteId}` : null,
  }
  const sharePath = settings.shareSlug ? noteSharePath(settings.shareSlug) : undefined
  const assetContext = shareContext && (savedSettings ? savedSettings.shareSlug : shareContext)
  const assetQuery = assetContext
    ? `share=${encodeURIComponent(assetContext)}`
    : persisted ? `note=${encodeURIComponent(noteId)}` : undefined
  const currentRichLanguage = React.useEffectEvent(() => richMarkdown({ assetQuery, uploadOrigin }))
  const site = authorDialog ? publicationSite(folders, folderId) : undefined
  const publicationPrefix = `${(site && folderId && publicFolderPath(folders, site, folderId)) || "/p"}/`

  const enqueueSave = React.useCallback(<T,>(run: () => Promise<T>) => {
    const operation = saveQueue.current.then(run)
    saveQueue.current = operation.then(() => undefined, () => undefined)
    return operation
  }, [])

  const acceptSave = React.useCallback((data: SaveResponse) => {
    revisionRef.current = data.revision
    if (canManageSavedNote && hasSettings(data)) setSavedSettings(data)
    localCollabProvider.broadcastLocal({ noteId, revision: data.revision })
  }, [canManageSavedNote, noteId])

  const saveEdits = React.useCallback(async () => {
    while (true) {
      const creating = revisionRef.current === 0
      const edits = pendingCreation.current ?? {
        content: contentRef.current,
        title: manualTitleRef.current,
        tags: tagsRef.current,
      }
      if (creating) {
        if (!workspaceSlug || !hasQuickNoteText(edits.content, edits.title)) {
          setStatus("Draft")
          return revisionRef.current
        }
        pendingCreation.current = edits
      } else if (
        edits.content === lastSaved.current.content &&
        edits.title === lastSaved.current.title &&
        edits.tags === lastSaved.current.tags
      ) {
        setStatus("Saved")
        return revisionRef.current
      }
      setStatus("Saving")
      const body = JSON.stringify({
        ...edits,
        ...(creating ? { workspace: workspaceSlug } : { revision: revisionRef.current }),
      })
      const response = await fetch(`/api/notes/${noteId}`, {
        method: creating ? "POST" : "PATCH",
        headers: noteHeaders(shareContextRef.current),
        body,
        keepalive: new Blob([body]).size <= 64 * 1024,
      })
      if (creating && !response.ok && response.status < 500 && response.status !== 409) {
        pendingCreation.current = null
      }
      const data = await readSaveResponse(response)
      acceptSave(data)
      lastSaved.current = edits
      pendingCreation.current = null
      if (creating) {
        setPersisted(true)
        const url = new URL(window.location.href)
        if (url.pathname === `/w/${workspaceSlug}/note/${noteId}` && url.searchParams.get("draft") === "quick") {
          url.searchParams.delete("draft")
          window.history.replaceState(null, "", url)
        }
        refresh()
      }
    }
  }, [acceptSave, noteId, refresh, workspaceSlug])

  const reportEditSaveError = React.useCallback((error: unknown) => {
    if (error instanceof RevisionConflict) {
      setStatus("Out of date")
      toast("This note changed somewhere else. Copy your text before reloading.")
    } else {
      setStatus("Not saved")
    }
  }, [])

  const flush = React.useCallback(() => {
    if (saving.current) return saving.current
    saving.current = enqueueSave(saveEdits)
      .catch((error: unknown) => {
        reportEditSaveError(error)
        return revisionRef.current
      })
      .finally(() => {
        saving.current = null
      })
    return saving.current
  }, [enqueueSave, reportEditSaveError, saveEdits])

  const saveSettings = (patch: NoteSettingsPatch) => enqueueSave(async () => {
    // Both writes must use the exact revision left by the preceding write.
    let revision: number
    try {
      // Include Markdown inserted by uploads started before the modal opened.
      while (imageUploads.current.size) await Promise.all(imageUploads.current)
      revision = await saveEdits()
    } catch (error) {
      reportEditSaveError(error)
      if (error instanceof RevisionConflict) {
        throw new Error("This note changed somewhere else. Copy your unsaved edits before reloading.", { cause: error })
      }
      const details = error instanceof Error ? ` ${error.message}` : ""
      throw new Error(`Save the note before changing these settings.${details}`, { cause: error })
    }
    const currentShareContext = shareContextRef.current
    const response = await fetch(`/api/notes/${noteId}`, {
      method: "PATCH",
      headers: noteHeaders(currentShareContext),
      body: JSON.stringify({ ...patch, revision }),
    })
    const data = await readSaveResponse(response).catch((error: unknown) => {
      if (error instanceof RevisionConflict) setStatus("Out of date")
      throw error
    })
    acceptSave(data)
    if (!hasSettings(data)) throw new Error("The server did not return the saved settings.")
    if (data.tags) {
      if (lastSaved.current.tags === tagsRef.current) {
        tagsRef.current = data.tags
        setTags(data.tags)
      }
      lastSaved.current = { ...lastSaved.current, tags: data.tags }
    }

    if (currentShareContext && patch.share) {
      // Future requests must not send a revoked edit-link context while navigation is pending.
      shareContextRef.current = data.shareView === "edit" ? data.shareSlug ?? undefined : undefined
      if (data.shareSlug !== currentShareContext) {
        setAuthorDialog(null)
        const workspacePath = safeNextPath(data.workspaceNotePath)
        replace(data.shareSlug ? noteSharePath(data.shareSlug) : workspacePath ?? "/", { scroll: false })
        return data
      }
    }
    refresh()
    return data
  })

  const schedule = React.useCallback(() => {
    setStatus("Unsaved")
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      timer.current = null
      void flush()
    }, 700)
  }, [flush])

  const uploadImage = React.useCallback(async (file: File) => {
    const body = new FormData()
    body.set("file", file)
    if (revisionRef.current > 0) body.set("noteId", noteId)
    else body.set("draftNoteId", noteId)
    if (shareContextRef.current) body.set("shareSlug", shareContextRef.current)
    const response = await fetch("/api/uploads", { method: "POST", body })
    const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null
    if (!response.ok || !data?.url) {
      throw new Error(data?.error ?? "The image was not uploaded.")
    }
    return data.url
  }, [noteId])

  const trackImageUpload = React.useCallback((upload: Promise<void>) => {
    const pending = imageUploads.current
    const operation = upload.catch((error: unknown) => {
      toast(error instanceof Error ? error.message : "The image was not uploaded.")
    }).finally(() => { pending.delete(operation) })
    pending.add(operation)
  }, [])

  React.useEffect(() => {
    registerNoteUi({
      noteId,
      viewMode: mode,
      setViewMode,
      overlayOpen: authorDialog !== null,
      sharePath: canManage ? sharePath : undefined,
      openShare: canManage ? () => setAuthorDialog("share") : undefined,
      openPublish: canManage ? () => setAuthorDialog("publish") : undefined,
      flush,
    })
    return () => registerNoteUi(null)
  }, [authorDialog, canManage, flush, mode, noteId, sharePath])

  React.useEffect(() => {
    localCollabProvider.connect(noteId)
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") void flush()
    }
    document.addEventListener("visibilitychange", saveWhenHidden)
    return () => {
      document.removeEventListener("visibilitychange", saveWhenHidden)
      localCollabProvider.disconnect()
      if (timer.current) window.clearTimeout(timer.current)
      void flush()
    }
  }, [flush, noteId])

  React.useEffect(() => {
    if (!sourceHost.current || !richHost.current) return
    const wrap = (before: string, after = before) => {
      const view = activeEditor()
      if (!view) return
      view.dispatch(
        view.state.changeByRange((range) => {
          const text = view.state.sliceDoc(range.from, range.to)
          return {
            changes: { from: range.from, to: range.to, insert: before + text + after },
            range: EditorSelection.range(
              range.from + before.length,
              range.from + before.length + text.length
            ),
          }
        })
      )
    }
    const prefixLines = (prefix: string) => {
      const view = activeEditor()
      if (!view) return
      const state = view.state
      const start = state.doc.lineAt(state.selection.main.from).number
      const end = state.doc.lineAt(state.selection.main.to).number
      const changes = []
      for (let number = start; number <= end; number += 1) {
        const line = state.doc.line(number)
        if (prefix === "## ") {
          const plain = line.text.replace(/^#{1,6}\s+/, "")
          changes.push({
            from: line.from,
            to: line.to,
            insert: line.text.startsWith("## ") ? plain : `## ${plain}`,
          })
        } else if (line.text.startsWith(prefix)) {
          changes.push({ from: line.from, to: line.from + prefix.length, insert: "" })
        } else {
          changes.push({ from: line.from, to: line.from, insert: prefix })
        }
      }
      view.dispatch({ changes })
    }
    const insert = (text: string) => {
      const view = activeEditor()
      if (view) view.dispatch(view.state.replaceSelection(text))
    }
    const linked = linkedEditors((markdown) => {
      contentRef.current = markdown
      setContent(markdown)
      splitScroll.current?.invalidate()
      schedule()
    })
    const common = [
      drawSelection(),
      indentOnInput(),
      bracketMatching(),
      autocompletion(),
      highlightSelectionMatches(),
      editorWritingTheme,
      imageDropPositions,
      imageDropHandlers((target, position, files) => {
        const drop = Symbol()
        target.dispatch(beginImageDrop(drop, position))
        trackImageUpload((async () => {
          const urls: string[] = []
          for (const file of files) {
            if (!isEditorMounted(target)) return
            try {
              const url = await uploadImage(file)
              urls.push(uploadOrigin ? new URL(url, uploadOrigin).href : url)
            } catch (error) {
              if (isEditorMounted(target)) {
                toast(error instanceof Error ? error.message : "The image was not uploaded.")
              }
            }
          }
          if (isEditorMounted(target)) target.dispatch(finishImageDrop(target.state, drop, urls))
        })())
      }),
      EditorView.updateListener.of((update) => {
        if (update.geometryChanged) splitScroll.current?.invalidate()
      }),
    ]
    const sharedKeys = [indentWithTab, ...completionKeymap, ...actionKeymap, ...defaultKeymap]
    const source = EditorState.create({
      doc: contentRef.current,
      extensions: [
        common,
        history(),
        yamlFrontmatter({ content: markdown({ codeLanguages: languages }) }),
        placeholder("Start writing in Markdown..."),
        keymap.of([...sharedKeys, ...historyKeymap, ...searchKeymap]),
        EditorView.contentAttributes.of({ "aria-label": "Markdown editor" }),
        settingsCompartment.of(currentEditorExtensions()),
      ],
    })
    const rich = EditorState.create({
      doc: source.doc,
      extensions: [
        common,
        richSettingsCompartment.of(currentRichSettings()),
        richLanguageCompartment.of(currentRichLanguage()),
        placeholder("Start writing..."),
        EditorView.contentAttributes.of({ "aria-label": "Visual Markdown editor" }),
        keymap.of([
          ...sharedKeys,
          ...historyKeymap.flatMap((binding) => {
            const command = binding.run === undo ? undo : binding.run === redo ? redo : undefined
            return command ? [{ ...binding, run: () => { linked.history(command, "rich"); return true } }] : []
          }),
          ...searchKeymap,
        ]),
        EditorView.domEventHandlers({
          beforeinput(event) {
            const command = event.inputType === "historyUndo" ? undo : event.inputType === "historyRedo" ? redo : null
            if (!command) return false
            linked.history(command, "rich")
            return true
          },
        }),
      ],
    })
    const sourceEditor = new EditorView({
      state: source, parent: sourceHost.current,
      dispatchTransactions: (transactions) => linked.dispatch("source", transactions),
    })
    const richEditor = new EditorView({
      state: rich, parent: richHost.current,
      dispatchTransactions: (transactions) => linked.dispatch("rich", transactions),
    })
    linked.attach(sourceEditor, richEditor)
    sourceView.current = sourceEditor
    richView.current = richEditor
    setEditorBridge({
      noteId,
      wrap,
      prefixLines,
      insert,
      undo: () => { linked.history(undo, activePane()) },
      redo: () => { linked.history(redo, activePane()) },
      focus: () => activeEditor()?.focus(),
      openImage: () => {
        imagePickerView.current = activeEditor()
        imageInput.current?.click()
      },
    })
    return () => {
      setEditorBridge(null)
      sourceEditor.destroy()
      richEditor.destroy()
      sourceView.current = null
      richView.current = null
      imagePickerView.current = null
    }
  }, [activeEditor, activePane, isEditorMounted, noteId, schedule, trackImageUpload, uploadImage, uploadOrigin])

  React.useEffect(() => {
    sourceView.current?.dispatch({
      effects: settingsCompartment.reconfigure(currentEditorExtensions()),
    })
    richView.current?.dispatch({
      effects: richSettingsCompartment.reconfigure(currentRichSettings()),
    })
  }, [editorOptions, appEditorTheme])

  React.useEffect(() => {
    richView.current?.dispatch({
      effects: richLanguageCompartment.reconfigure(currentRichLanguage()),
    })
  }, [assetQuery, uploadOrigin])

  React.useEffect(() => {
    sourceView.current?.requestMeasure()
    richView.current?.requestMeasure()
  }, [editorFontSize, matchedTextSize])

  const onTitle = (value: string) => {
    manualTitleRef.current = value
    setManualTitle(value)
    schedule()
  }

  const addTag = () => {
    const next = tagDraft.trim().toLowerCase()
    if (!next || tagsRef.current.includes(next)) {
      setTagDraft("")
      return
    }
    const list = [...tagsRef.current, next]
    tagsRef.current = list
    setTags(list)
    setTagDraft("")
    schedule()
  }

  const removeTag = (tag: string) => {
    const list = tagsRef.current.filter((item) => item !== tag)
    tagsRef.current = list
    setTags(list)
    schedule()
  }

  const onImage = (file: File | undefined) => {
    const view = imagePickerView.current ?? activeEditor()
    imagePickerView.current = null
    if (!file || !view) return
    trackImageUpload(uploadImage(file)
      .then((url) => {
        if (!isEditorMounted(view)) return
        view.dispatch(view.state.replaceSelection(`![image](${url})`))
        if (activeEditor() === view && isEditingView(modeRef.current) &&
          !document.activeElement?.closest('[data-slot="dialog-content"]')) view.focus()
      }))
  }

  const split = mode === "split"
  const showEditor = split || mode === "editor"
  const showRichEditor = split || mode === "preview"
  // Match CodeMirror's line endings so Book mode can toggle tasks in imported notes.
  const bookContent = content.replace(/\r\n?/g, "\n")
  const editorStyle = editorSourceStyle(
    editorTheme,
    editorFontSize,
    accountPreferences ? undefined : sharedEditorPreferences?.textSize
  ) as React.CSSProperties

  const toggleTask = ({ from, to }: { from: number; to: number }, checked: boolean) => {
    const view = sourceView.current
    // A render can lag behind a more recent edit. Don't apply old offsets.
    if (!view || contentRef.current !== content) return
    view.dispatch({
      changes: { from, to, insert: checked ? "x" : " " },
      annotations: isolateHistory.of("full"),
    })
  }

  React.useEffect(() => {
    const previous = previousMode.current
    previousMode.current = mode
    const source = sourceView.current
    const rich = richView.current
    if (!source || !rich) return
    source.requestMeasure()
    rich.requestMeasure()
    const pane = previous === "preview" ? "rich" : previous === "editor" ? "source" : lastActivePane.current
    const nextPane = mode === "preview" ? "rich" : mode === "editor" ? "source" : pane
    if ((mode === "split" && previous !== "split") || nextPane !== pane) {
      const from = pane === "source" ? source : rich
      const to = from === source ? rich : source
      to.dispatch({
        selection: from.state.selection,
        scrollIntoView: mode !== "split",
        annotations: Transaction.addToHistory.of(false),
      })
      if (mode !== "split" && from.hasFocus) to.focus()
    }
    if (mode !== "split") return

    const sync = connectSplitScroll(source, rich, pane)
    splitScroll.current = sync
    return () => {
      splitScroll.current = null
      sync.disconnect()
    }
  }, [mode, noteId])

  const saveError = status === "Out of date" || status === "Not saved"
  const inWorkspaceHeader = Boolean(workspace)

  return (
    <div
      data-slot={inWorkspaceHeader ? "workspace-note-editor" : "shared-note-editor"}
      className={cn(
        "@container flex h-full min-h-0 flex-col",
        inWorkspaceHeader ? "bg-sidebar" : "bg-workspace-paper"
      )}
    >
      <header
        data-slot="note-editor-header"
        className={inWorkspaceHeader
          ? "workspace-note-header-frame"
          : "grid shrink-0 gap-1.5 px-4 pt-3 pb-2 @md:px-7 @md:pt-5 @md:pb-3"}
      >
        <div className={inWorkspaceHeader
          ? "workspace-note-header grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1 gap-y-1 px-1.5 py-0 md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-2 md:px-2 md:py-1.5 md:@2xl:min-h-11 md:@2xl:grid-cols-[minmax(14rem,1fr)_minmax(0,1fr)_minmax(14rem,1fr)]"
          : "flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-1.5"}
        >
          {workspace ? (
            <div className="min-w-0 md:col-span-full md:@2xl:col-span-1">
              <FolderTrail
                workspace={workspace}
                folders={folders}
                folderId={folderId}
                quickNote={quickNote}
                variant="editor"
              />
            </div>
          ) : null}
          <h1
            aria-label={title || "Untitled"}
            className={cn(
              "min-w-0",
              inWorkspaceHeader ? "max-md:@max-[21rem]:col-span-2 md:col-span-full md:@min-[21rem]:col-span-1" : "flex-[1_1_16rem]"
            )}
          >
            <input
              value={!persisted && manualTitle === undefined && title === untitledNoteTitle ? "" : title}
              onChange={(event) => onTitle(event.target.value)}
              className={cn(
                "w-full min-w-0 rounded-lg bg-transparent outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
                inWorkspaceHeader
                  ? "h-8 px-1 text-start text-sm font-medium not-focus:truncate hover:bg-sidebar-accent/70 focus:bg-sidebar-accent md:px-2 md:text-center"
                  : "workspace-title h-11 @xl:h-14"
              )}
              placeholder="Untitled"
              aria-label="Title"
              title={inWorkspaceHeader ? title || "Untitled" : undefined}
            />
          </h1>
          <div className={cn(
            "flex min-w-0 flex-wrap items-center gap-1.5",
            inWorkspaceHeader
              ? "justify-end max-md:@max-[21rem]:col-span-full md:col-span-full md:@min-[21rem]:col-span-1"
              : "@md:pb-1"
          )}>
            <span
              role="status"
              className={cn(
                "sr-only",
                status === "Saving" && (inWorkspaceHeader
                  ? "text-xs text-muted-foreground @5xl:not-sr-only"
                  : "text-xs text-muted-foreground @xl:not-sr-only @xl:mr-2")
              )}
            >
              {saveError ? "" : status}
            </span>
            <ToggleGroup
              aria-label="View mode"
              size="sm"
              spacing={0.5}
              className={cn("max-w-full flex-wrap p-0.5", inWorkspaceHeader ? "bg-sidebar-accent" : "bg-workspace-tile")}
              value={[mode]}
              onValueChange={([next]) => void primaryViews.find((item) => item.mode === next)?.action()}
            >
              {primaryViews.map((item) => (
                <ToggleGroupItem
                  key={item.mode}
                  value={item.mode}
                  aria-label={editorViewLabels[item.mode]}
                  title={editorViewLabels[item.mode]}
                  className={cn(
                    "w-7 px-0 text-muted-foreground data-pressed:text-foreground data-pressed:shadow-sm",
                    inWorkspaceHeader ? "data-pressed:bg-sidebar-border" : "data-pressed:bg-card"
                  )}
                >
                  <HugeiconsIcon icon={item.icon} className="size-4" aria-hidden="true" />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <NoteTags
              tags={tags}
              draft={tagDraft}
              onDraft={setTagDraft}
              onAdd={addTag}
              onRemove={removeTag}
              inWorkspaceHeader={inWorkspaceHeader}
            />
            {canManage ? (
              <Button
                size="sm"
                aria-label="Share"
                title="Share"
                className={cn("rounded-full", inWorkspaceHeader ? "px-2 @3xl:px-2.5" : "px-2.5")}
                onClick={() => void actions.share.open()}
              >
                <HugeiconsIcon icon={Share01Icon} />
                <span className={inWorkspaceHeader ? "hidden @3xl:inline" : "hidden @sm:inline"}>Share</span>
              </Button>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className={cn(
                      "rounded-full text-muted-foreground",
                      inWorkspaceHeader ? "bg-sidebar-accent" : "bg-workspace-tile"
                    )}
                  />
                }
                aria-label="More note actions"
                title="More note actions"
              >
                <HugeiconsIcon icon={MoreHorizontalIcon} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuRadioGroup
                  aria-label="Other views"
                  value={mode}
                  onValueChange={(next) => void overflowViews.find((item) => item.mode === next)?.action()}
                >
                  {overflowViews.map((item) => (
                    <DropdownMenuRadioItem key={item.mode} value={item.mode} closeOnClick>
                      {editorViewLabels[item.mode]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                {canManage ? (
                  <>
                    <DropdownMenuSeparator />
                    {sharePath ? (
                      <DropdownMenuItem onClick={() => void actions.share.copyLink()}>
                        <HugeiconsIcon icon={Copy01Icon} />
                        Copy share link
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem onClick={() => void actions.publish.open()}>
                      {settings.published ? "Publication settings" : "Publish"}
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <div
        className={inWorkspaceHeader
          ? "flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-workspace-paper md:rounded-2xl"
          : "contents"}
      >
        {saveError ? (
          <p
            role="alert"
            className={cn(
              "mx-4 mb-2 shrink-0 rounded-lg bg-destructive/10 px-3 py-1.5 text-xs text-destructive @md:mx-7",
              inWorkspaceHeader && "mt-2"
            )}
          >
            {status}
          </p>
        ) : null}
        <NotePanes
          split={split}
          showEditor={showEditor}
          showRichEditor={showRichEditor}
          editor={
            <div
              ref={sourceHost}
              className="editor-source size-full"
              style={editorStyle}
              onFocusCapture={() => { lastActivePane.current = "source" }}
            />
          }
          richEditor={
            <div
              ref={richHost}
              className="editor-source editor-rich size-full"
              style={editorStyle}
              onFocusCapture={() => { lastActivePane.current = "rich" }}
            />
          }
        >
          {mode === "slide" ? (
            <div className="col-span-full mx-3 mb-3 min-h-0 overflow-hidden rounded-2xl @md:mx-6 @md:mb-5">
              <SlideView content={content} assetQuery={assetQuery} uploadOrigin={uploadOrigin} />
            </div>
          ) : null}
          {mode === "book" ? (
            <section
              tabIndex={0}
              aria-label="Markdown preview"
              className="min-h-0 min-w-0 overflow-auto bg-workspace-paper focus-visible:-outline-offset-2 focus-visible:outline-2"
            >
              <div>
                {content.trim() ? (
                  <MarkdownView
                    content={bookContent}
                    assetQuery={assetQuery}
                    uploadOrigin={uploadOrigin}
                    onTaskToggle={toggleTask}
                    className="markdown prose prose-neutral dark:prose-invert mx-auto max-w-2xl px-6 py-8 prose-headings:tracking-tight prose-h1:font-semibold prose-h2:font-semibold prose-hr:my-8 @md:px-8 @md:py-10"
                  />
                ) : (
                  <p className="mx-auto max-w-[74ch] px-6 py-6 text-sm text-muted-foreground @md:px-8">
                    Your preview will appear here as you write.
                  </p>
                )}
              </div>
            </section>
          ) : null}
        </NotePanes>
      </div>
      <input
        ref={imageInput}
        data-image-input
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(event) => {
          onImage(event.target.files?.[0])
          event.target.value = ""
        }}
      />
      {canManage && authorDialog ? (
        <NoteAuthorDialog
          tab={authorDialog}
          onTabChange={setAuthorDialog}
          noteId={noteId}
          title={title}
          authorName={authorName}
          settings={settings}
          save={saveSettings}
          close={() => setAuthorDialog(null)}
          uploadCover={uploadImage}
          imageUploadLimitMb={imageUploadLimitMb}
          assetQuery={`note=${encodeURIComponent(noteId)}`}
          uploadOrigin={uploadOrigin}
          publicationPrefix={publicationPrefix}
          pathForSlug={(publicationSlug) => canonicalNotePublicPath(folders, { id: noteId, folderId, publicationSlug, published: true })}
        />
      ) : null}
    </div>
  )
}
