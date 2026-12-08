"use client"

import { autocompletion, completionKeymap } from "@codemirror/autocomplete"
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
} from "@codemirror/commands"
import { markdown } from "@codemirror/lang-markdown"
import {
  bracketMatching,
  defaultHighlightStyle,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language"
import { languages } from "@codemirror/language-data"
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search"
import { Compartment, EditorSelection, EditorState, Prec } from "@codemirror/state"
import { oneDarkHighlightStyle, oneDarkTheme } from "@codemirror/theme-one-dark"
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view"
import {
  Cancel01Icon,
  CheckListIcon,
  CodeIcon,
  Comment01Icon,
  Copy01Icon,
  Edit02Icon,
  HeadingIcon,
  Image01Icon,
  Layout2ColumnIcon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  MinusSignIcon,
  MoreHorizontalIcon,
  Redo02Icon,
  Share01Icon,
  SourceCodeIcon,
  TableIcon,
  Tag01Icon,
  TextBoldIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { tags as tokenTags } from "@lezer/highlight"
import { useRouter } from "next/navigation"
import { getDocumentTheme, useDocumentTheme } from "@/lib/document-theme"
import * as React from "react"
import { toast } from "sonner"

import { actions } from "@/lib/actions"
import { editorShortcut } from "@/lib/actions/shortcuts"
import { localCollabProvider } from "@/lib/collab/provider"
import { registerNoteUi, setEditorBridge } from "@/lib/editor-bridge"
import { noteTitleFromMarkdown, untitledNoteTitle } from "@/lib/note-title"
import { notePublicPath } from "@/lib/paths"
import { hasQuickNoteText } from "@/lib/quick-note"
import { connectSplitScroll } from "@/lib/split-scroll"
import type { Access, FolderRecord, ShareView } from "@/lib/types"
import { cn } from "@/lib/utils"
import { getViewMode, subscribeViewMode } from "@/lib/view-mode"
import { FolderTrail } from "@/components/folder-trail"
import { MarkdownView } from "@/components/markdown-view"
import { NotePanes } from "@/components/note-panes"
import { SlideView } from "@/components/slide-view"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

const themeCompartment = new Compartment()

const writingHighlight = (base: HighlightStyle) =>
  syntaxHighlighting(HighlightStyle.define(
    base.specs.map((style) =>
      style.tag === tokenTags.heading
        ? { tag: tokenTags.heading, color: "var(--workspace-accent)", fontWeight: "600" }
        : style
    )
  ))

const lightEditorSyntax = writingHighlight(defaultHighlightStyle)
const darkEditorSyntax = [oneDarkTheme, writingHighlight(oneDarkHighlightStyle)]

const writingTheme = Prec.high(EditorView.theme({
  "&": { height: "100%", color: "var(--foreground)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-mono, ui-monospace), monospace",
    fontSize: "var(--editor-font-size)",
    lineHeight: "1.7",
  },
  ".cm-content": { paddingBlock: "1.5rem", caretColor: "var(--foreground)" },
  ".cm-line": { paddingInline: "0.75rem 1.5rem" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    border: "none",
    color: "var(--muted-foreground)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "2.25rem",
    paddingInline: "0.75rem 0.25rem",
    fontSize: "0.75rem",
    lineHeight: "calc(var(--editor-font-size) * 1.7)",
  },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
  ".cm-activeLine, .cm-activeLineGutter": {
    backgroundColor: "color-mix(in oklch, var(--foreground) 4%, transparent)",
  },
  ".cm-activeLineGutter": { color: "var(--foreground)" },
  ".cm-placeholder": { color: "var(--muted-foreground)" },
}))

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

const primaryTools = [
  [
    { action: actions.edit.undo, icon: Redo02Icon, flip: true },
    { action: actions.edit.redo, icon: Redo02Icon },
  ],
  [
    { action: actions.edit.heading, icon: HeadingIcon },
    { action: actions.edit.bold, icon: TextBoldIcon },
    { action: actions.edit.italic, icon: TextItalicIcon },
    { action: actions.edit.bulletList, icon: LeftToRightListBulletIcon },
    { action: actions.edit.link, icon: Link01Icon },
  ],
] as const

const moreTools = [
  { action: actions.edit.strike, icon: TextStrikethroughIcon },
  { action: actions.edit.code, icon: CodeIcon },
  { action: actions.edit.codeBlock, icon: SourceCodeIcon },
  { action: actions.edit.orderedList, icon: LeftToRightListNumberIcon },
  { action: actions.edit.taskList, icon: CheckListIcon },
  { action: actions.edit.image, icon: Image01Icon },
  { action: actions.edit.table, icon: TableIcon },
  { action: actions.edit.separator, icon: MinusSignIcon },
  { action: actions.edit.comment, icon: Comment01Icon },
]

const NoteTags = ({
  tags,
  draft,
  onDraft,
  onAdd,
  onRemove,
}: {
  tags: string[]
  draft: string
  onDraft: (value: string) => void
  onAdd: () => void
  onRemove: (tag: string) => void
}) => (
  <Popover>
    <PopoverTrigger
      render={
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            "min-w-0 gap-1.5 rounded-full px-2.5",
            tags.length ? "bg-workspace-chip text-foreground" : "bg-workspace-tile text-muted-foreground"
          )}
        />
      }
      aria-label={tags.length ? `Tags (${tags.length})` : "Tags"}
      title="Tags"
    >
      <HugeiconsIcon icon={Tag01Icon} />
      {tags.length > 0 ? (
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
  { action: actions.view.editor, mode: "editor", label: "Edit", icon: Edit02Icon },
  { action: actions.view.split, mode: "split", label: "Split", icon: Layout2ColumnIcon },
  { action: actions.view.preview, mode: "preview", label: "Preview", icon: ViewIcon },
] as const

const overflowViews = [
  { action: actions.view.book, mode: "book", label: "Book" },
  { action: actions.view.slide, mode: "slide", label: "Slides" },
] as const

type NoteEdits = { content: string; title: string | undefined; tags: string[] }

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
  folders,
  folderId,
  quickNote,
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
  folders: FolderRecord[]
  folderId: string | null
  quickNote?: boolean
  canManage: boolean
  workspace?: { slug: string; name: string }
}) => {
  const host = React.useRef<HTMLDivElement>(null)
  const previewRef = React.useRef<HTMLElement>(null)
  const viewRef = React.useRef<EditorView | null>(null)
  const splitScroll = React.useRef<ReturnType<typeof connectSplitScroll> | null>(null)
  const imageInput = React.useRef<HTMLInputElement>(null)
  const formattingApplied = React.useRef(false)
  const resolvedTheme = useDocumentTheme()
  const { refresh } = useRouter()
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
  const [shareOpen, setShareOpen] = React.useState(false)
  const [publishOpen, setPublishOpen] = React.useState(false)
  const mode = React.useSyncExternalStore(subscribeViewMode, getViewMode, () => "split" as const)
  const previousMode = React.useRef(mode)
  const revisionRef = React.useRef(initialRevision)
  const contentRef = React.useRef(initialContent)
  const manualTitleRef = React.useRef(initialManualTitle)
  const tagsRef = React.useRef(initialTags)
  const lastSaved = React.useRef<NoteEdits>({
    content: initialContent,
    title: initialManualTitle,
    tags: initialTags,
  })
  const pendingCreation = React.useRef<NoteEdits | null>(null)
  const saving = React.useRef<Promise<number> | null>(null)
  const timer = React.useRef<number | null>(null)
  const canManage = canManageSavedNote && persisted

  const flush = React.useCallback(() => {
    if (saving.current) return saving.current
    const save = async () => {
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
          headers: { "content-type": "application/json" },
          body,
          keepalive: new Blob([body]).size <= 64 * 1024,
        })
        if (response.status === 409) {
          setStatus("Out of date")
          toast("This note changed somewhere else. Copy your text before reloading.")
          return revisionRef.current
        }
        if (!response.ok) {
          if (creating && response.status < 500) pendingCreation.current = null
          setStatus("Not saved")
          return revisionRef.current
        }
        const data = (await response.json()) as { revision: number }
        revisionRef.current = data.revision
        lastSaved.current = edits
        pendingCreation.current = null
        localCollabProvider.broadcastLocal({ noteId, revision: data.revision })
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
    }
    saving.current = save()
      .catch(() => {
        setStatus("Not saved")
        return revisionRef.current
      })
      .finally(() => {
        saving.current = null
      })
    return saving.current
  }, [noteId, refresh, workspaceSlug])

  const schedule = React.useCallback(() => {
    setStatus("Unsaved")
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      timer.current = null
      void flush()
    }, 700)
  }, [flush])

  React.useEffect(() => {
    registerNoteUi({
      noteId,
      overlayOpen: shareOpen || publishOpen,
      shareSlug: canManage ? shareSlug ?? undefined : undefined,
      openShare: canManage ? () => setShareOpen(true) : undefined,
      openPublish: canManage ? () => setPublishOpen(true) : undefined,
      flush,
    })
    return () => registerNoteUi(null)
  }, [canManage, flush, noteId, publishOpen, shareOpen, shareSlug])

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
    if (!host.current) return
    const wrap = (before: string, after = before) => {
      const view = viewRef.current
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
      const view = viewRef.current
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
      viewRef.current?.dispatch(viewRef.current.state.replaceSelection(text))
    }
    const updateListener = EditorView.updateListener.of((update) => {
      if (update.geometryChanged) splitScroll.current?.invalidate()
      if (!update.docChanged) return
      contentRef.current = update.state.doc.toString()
      setContent(contentRef.current)
      schedule()
    })
    const state = EditorState.create({
      doc: contentRef.current,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        placeholder("Start writing in Markdown..."),
        autocompletion(),
        highlightSelectionMatches(),
        markdown({ codeLanguages: languages }),
        keymap.of([
          indentWithTab,
          ...completionKeymap,
          ...actionKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
        ]),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "Markdown editor" }),
        writingTheme,
        themeCompartment.of(getDocumentTheme() === "dark" ? darkEditorSyntax : lightEditorSyntax),
        updateListener,
      ],
    })
    const view = new EditorView({ state, parent: host.current })
    viewRef.current = view
    setEditorBridge({
      noteId,
      view,
      wrap,
      prefixLines,
      insert,
      undo: () => actions.edit.undo(),
      redo: () => actions.edit.redo(),
      focus: () => view.focus(),
      openImage: () => imageInput.current?.click(),
    })
    return () => {
      setEditorBridge(null)
      view.destroy()
      viewRef.current = null
    }
  }, [noteId, schedule])

  React.useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeCompartment.reconfigure(
        (resolvedTheme ?? getDocumentTheme()) === "dark" ? darkEditorSyntax : lightEditorSyntax
      ),
    })
  }, [noteId, resolvedTheme, schedule])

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

  const onImage = async (file: File | undefined) => {
    if (!file) return
    const body = new FormData()
    body.set("file", file)
    if (revisionRef.current > 0) body.set("noteId", noteId)
    const response = await fetch("/api/uploads", { method: "POST", body })
    const data = (await response.json()) as { url?: string; error?: string }
    if (!response.ok || !data.url) {
      toast(data.error ?? "The image was not uploaded.")
      return
    }
    const view = viewRef.current
    view?.dispatch(view.state.replaceSelection(`![image](${data.url})`))
    view?.focus()
  }

  const split = mode === "split"
  const showEditor = split || mode === "editor"
  const showPreview = split || mode === "preview" || mode === "book"
  // Match CodeMirror's line endings so preview ranges also work on imported notes.
  const previewContent = content.replace(/\r\n?/g, "\n")

  const toggleTask = ({ from, to }: { from: number; to: number }, checked: boolean) => {
    const view = viewRef.current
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
    const view = viewRef.current
    const preview = previewRef.current
    view?.requestMeasure()
    if (mode !== "split" || !view || !preview) return

    const sync = connectSplitScroll(
      view,
      preview,
      previous === "preview" || previous === "book" ? "preview" : "editor"
    )
    splitScroll.current = sync
    return () => {
      splitScroll.current = null
      sync.disconnect()
    }
  }, [mode, noteId])

  React.useEffect(() => {
    splitScroll.current?.invalidate()
  }, [content])

  const saveError = status === "Out of date" || status === "Not saved"

  return (
    <div className="@container flex h-full min-h-0 flex-col bg-workspace-paper">
      <header className="grid shrink-0 gap-1.5 px-4 pt-3 pb-2 @md:px-7 @md:pt-5 @md:pb-3">
        {workspace ? (
          <div className="-m-1 min-w-0 max-h-20 overflow-y-auto p-1">
            <FolderTrail
              workspace={workspace}
              folders={folders}
              folderId={folderId}
              quickNote={quickNote}
              leaf={title || "Untitled"}
            />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-1.5">
          <h1 aria-label={title || "Untitled"} className="min-w-0 flex-[1_1_16rem]">
            <input
              value={!persisted && manualTitle === undefined && title === untitledNoteTitle ? "" : title}
              onChange={(event) => onTitle(event.target.value)}
              className="workspace-title h-11 w-full min-w-0 rounded-lg bg-transparent outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 @xl:h-14"
              placeholder="Untitled"
              aria-label="Title"
            />
          </h1>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 @md:pb-1">
            <span
              role="status"
              className={cn(
                "sr-only",
                status === "Saving" && "text-xs text-muted-foreground @xl:not-sr-only @xl:mr-2"
              )}
            >
              {saveError ? "" : status}
            </span>
            <ToggleGroup
              aria-label="View mode"
              size="sm"
              spacing={0.5}
              className="max-w-full flex-wrap bg-workspace-tile p-0.5"
              value={[mode]}
              onValueChange={([next]) => void primaryViews.find((item) => item.mode === next)?.action()}
            >
              {primaryViews.map((item) => (
                <ToggleGroupItem
                  key={item.mode}
                  value={item.mode}
                  aria-label={item.label}
                  title={item.label}
                  className="w-7 px-0 text-muted-foreground data-pressed:bg-card data-pressed:text-foreground data-pressed:shadow-sm"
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
            />
            {canManage ? (
              <Button
                size="sm"
                aria-label="Share"
                title="Share"
                className="rounded-full px-2.5"
                onClick={() => void actions.share.open()}
              >
                <HugeiconsIcon icon={Share01Icon} />
                <span className="hidden @sm:inline">Share</span>
              </Button>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon-sm" className="rounded-full bg-workspace-tile text-muted-foreground" />}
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
                      {item.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                {canManage ? (
                  <>
                    <DropdownMenuSeparator />
                    {shareSlug ? (
                      <DropdownMenuItem onClick={() => void actions.share.copyLink()}>
                        <HugeiconsIcon icon={Copy01Icon} />
                        Copy share link
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem onClick={() => void actions.publish.open()}>
                      {published ? "Publication settings" : "Publish"}
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      {saveError ? (
        <p role="alert" className="mx-4 mb-2 shrink-0 rounded-lg bg-destructive/10 px-3 py-1.5 text-xs text-destructive @md:mx-7">
          {status}
        </p>
      ) : null}
      {showEditor ? (
        <div
          role="group"
          aria-label="Markdown formatting"
          className="flex shrink-0 flex-wrap items-center gap-1.5 px-3 pb-2 @md:px-6 @md:pb-3"
        >
          {primaryTools.map((group) => (
            <div
              key={group[0].action.id}
              className="flex items-center rounded-full bg-workspace-tile p-0.5"
            >
              {group.map((tool) => (
                <Button
                  key={tool.action.id}
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full text-muted-foreground"
                  aria-label={tool.action.name}
                  title={tool.action.name}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void tool.action()}
                >
                  <HugeiconsIcon
                    icon={tool.icon}
                    className={"flip" in tool ? "-scale-x-100" : undefined}
                  />
                </Button>
              ))}
            </div>
          ))}
          <DropdownMenu onOpenChange={(open) => {
            if (open) formattingApplied.current = false
          }}>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="sm" className="rounded-full bg-workspace-tile px-2.5 text-muted-foreground" />}
              aria-label="More formatting"
              title="More formatting"
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} />
              <span className="text-xs">More</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-40"
              finalFocus={() => formattingApplied.current ? viewRef.current?.contentDOM ?? true : true}
            >
              {moreTools.map(({ action, icon }) => (
                <DropdownMenuItem
                  key={action.id}
                  onClick={() => {
                    formattingApplied.current = action !== actions.edit.image
                    void action()
                  }}
                >
                  <HugeiconsIcon icon={icon} />
                  {action.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
      <NotePanes
        split={split}
        showEditor={showEditor}
        editor={<div ref={host} className="size-full" />}
      >
        {mode === "slide" ? (
          <div className="col-span-full min-h-0 overflow-hidden rounded-2xl">
            <SlideView content={content} />
          </div>
        ) : null}
        {showPreview ? (
          <section
            ref={previewRef}
            tabIndex={0}
            aria-label="Markdown preview"
            className={cn(
              "min-h-0 min-w-0 overflow-auto bg-workspace-paper focus-visible:-outline-offset-2 focus-visible:outline-2",
              !split && "rounded-2xl"
            )}
          >
            <div>
              {content.trim() ? (
                <MarkdownView
                  content={previewContent}
                  sourceLines={split}
                  onTaskToggle={toggleTask}
                  className={cn(
                    "markdown prose prose-neutral dark:prose-invert mx-auto px-6 prose-headings:tracking-tight prose-h1:font-semibold prose-h2:font-semibold prose-hr:my-8 @md:px-8",
                    mode === "book"
                      ? "max-w-2xl py-8 @md:py-10"
                      : split ? "prose-sm max-w-[74ch] py-6" : "max-w-3xl py-8 @md:py-10"
                  )}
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
      <input
        ref={imageInput}
        data-image-input
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(event) => {
          void onImage(event.target.files?.[0])
          event.target.value = ""
        }}
      />
      {canManage ? (
        <>
          <ShareDialog
            open={shareOpen}
            onOpenChange={setShareOpen}
            noteId={noteId}
            flush={flush}
            shareSlug={shareSlug}
            shareView={shareView}
            readPermission={readPermission}
            writePermission={writePermission}
            commentsEnabled={commentsEnabled}
          />
          <PublishDialog
            open={publishOpen}
            onOpenChange={setPublishOpen}
            noteId={noteId}
            flush={flush}
            title={title}
            folders={folders}
            folderId={folderId}
            published={published}
            publicationSlug={publicationSlug}
            publicationDescription={publicationDescription}
            publicationCover={publicationCover}
            publicationTopics={publicationTopics}
            commentsEnabled={commentsEnabled}
          />
        </>
      ) : null}
    </div>
  )
}

const ShareDialog = ({
  open,
  onOpenChange,
  noteId,
  flush,
  shareSlug,
  shareView,
  readPermission,
  writePermission,
  commentsEnabled,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  noteId: string
  flush: () => Promise<number>
  shareSlug: string | null
  shareView: ShareView
  readPermission: Access
  writePermission: Access
  commentsEnabled: boolean
}) => {
  const [slug, setSlug] = React.useState(shareSlug ?? "")
  const [view, setView] = React.useState<ShareView>(shareView)
  const [read, setRead] = React.useState<Access>(readPermission)
  const [write, setWrite] = React.useState<Access>(writePermission)
  const [comments, setComments] = React.useState(commentsEnabled)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const save = async () => {
    setPending(true)
    setError(null)
    const revision = await flush()
    const response = await fetch(`/api/notes/${noteId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        revision,
        share: {
          slug: slug.trim() || null,
          view,
          read,
          write,
          commentsEnabled: comments,
        },
      }),
    })
    const data = (await response.json()) as { error?: string }
    setPending(false)
    if (!response.ok) {
      setError(data.error ?? "Could not save sharing.")
      return
    }
    toast("Sharing saved.")
    onOpenChange(false)
    window.location.reload()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="settings-fields">
        <DialogHeader>
          <DialogTitle>Share</DialogTitle>
          <DialogDescription>
            The link looks like /s/your-address
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Label htmlFor="share-slug">Address</Label>
          <Input
            id="share-slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="my_file"
          />
          <Label htmlFor="share-view">View</Label>
          <Select value={view} onValueChange={(value) => value && setView(value as ShareView)}>
            <SelectTrigger id="share-view" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="edit">Edit</SelectItem>
              <SelectItem value="view">View</SelectItem>
              <SelectItem value="book">Book</SelectItem>
              <SelectItem value="slide">Slides</SelectItem>
            </SelectContent>
          </Select>
          <Label htmlFor="share-read">Read</Label>
          <AccessSelect id="share-read" value={read} onChange={setRead} linkLabel="Anyone with the link" />
          <Label htmlFor="share-write">Write</Label>
          <AccessSelect id="share-write" value={write} onChange={setWrite} linkLabel="Anyone signed in with the link" />
          <label className="flex items-center justify-between text-sm">
            Comments
            <Switch checked={comments} onCheckedChange={setComments} />
          </label>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              if (!slug.trim()) return
              void actions.share.copyLink(slug.trim())
            }}
          >
            Copy link
          </Button>
          <Button onClick={() => void save()} disabled={pending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const PublishDialog = ({
  open,
  onOpenChange,
  noteId,
  flush,
  title,
  folders,
  folderId,
  published,
  publicationSlug,
  publicationDescription,
  publicationCover,
  publicationTopics,
  commentsEnabled,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  noteId: string
  flush: () => Promise<number>
  title: string
  folders: FolderRecord[]
  folderId: string | null
  published: boolean
  publicationSlug: string | null
  publicationDescription: string
  publicationCover: string | null
  publicationTopics: string[]
  commentsEnabled: boolean
}) => {
  const [slug, setSlug] = React.useState(publicationSlug ?? "")
  const [description, setDescription] = React.useState(publicationDescription)
  const [topics, setTopics] = React.useState(publicationTopics.join(", "))
  const [cover, setCover] = React.useState(publicationCover)
  const [comments, setComments] = React.useState(commentsEnabled)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const path = notePublicPath(folders, {
    folderId,
    published: true,
    publicationSlug: slug || "page",
  })

  const uploadCover = async (file: File | undefined) => {
    if (!file) return
    const body = new FormData()
    body.set("file", file)
    body.set("noteId", noteId)
    const response = await fetch("/api/uploads", { method: "POST", body })
    const data = (await response.json()) as { url?: string; error?: string }
    if (!response.ok || !data.url) {
      setError(data.error ?? "The cover was not uploaded.")
      return
    }
    setCover(data.url)
  }

  const save = async (status: "draft" | "published") => {
    setPending(true)
    setError(null)
    const revision = await flush()
    const response = await fetch(`/api/notes/${noteId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        revision,
        publication: {
          status,
          description,
          topics: topics.split(",").map((topic) => topic.trim()).filter(Boolean),
          slug: slug || title,
          coverPath: cover,
          commentsEnabled: comments,
        },
      }),
    })
    const data = (await response.json()) as { error?: string }
    setPending(false)
    if (!response.ok) {
      setError(data.error ?? "Could not update publication.")
      return
    }
    toast(status === "published" ? "Published." : "Unpublished.")
    onOpenChange(false)
    window.location.reload()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="settings-fields">
        <DialogHeader>
          <DialogTitle>Publish</DialogTitle>
          <DialogDescription>
            {published ? "This page is public." : "Publish it when it should be indexed."}{" "}
            {path}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Label htmlFor="pub-slug">Address</Label>
          <Input id="pub-slug" value={slug} onChange={(event) => setSlug(event.target.value)} />
          <Label htmlFor="pub-desc">Description</Label>
          <Textarea
            id="pub-desc"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <Label htmlFor="pub-topics">Topics</Label>
          <Input
            id="pub-topics"
            value={topics}
            onChange={(event) => setTopics(event.target.value)}
            placeholder="cooking, notes"
          />
          <Label htmlFor="pub-cover">Cover image</Label>
          <Input
            id="pub-cover"
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            onChange={(event) => void uploadCover(event.target.files?.[0])}
          />
          {cover ? (
            // User uploads are served by this app and are not passed through the image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="h-28 w-full rounded-md object-cover" />
          ) : null}
          <label className="flex items-center justify-between text-sm">
            Comments
            <Switch checked={comments} onCheckedChange={setComments} />
          </label>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          {published ? (
            <Button variant="outline" disabled={pending} onClick={() => void save("draft")}>
              Unpublish
            </Button>
          ) : null}
          <Button disabled={pending} onClick={() => void save("published")}>
            Publish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const AccessSelect = ({
  id,
  value,
  onChange,
  linkLabel,
}: {
  id: string
  value: Access
  onChange: (value: Access) => void
  linkLabel: string
}) => (
  <Select value={value} onValueChange={(next) => next && onChange(next as Access)}>
    <SelectTrigger id={id} className="w-full">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="owner">Only me</SelectItem>
      <SelectItem value="workspace">Workspace members</SelectItem>
      <SelectItem value="link">{linkLabel}</SelectItem>
    </SelectContent>
  </Select>
)
