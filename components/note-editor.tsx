"use client";

import {useInternalLinks} from "./internal-links";
import {richLinks} from "@/lib/rich-links";
import { CommentsToggle, useComments } from "./note-comments";
import { commentExtensions, connectComments } from "./comment-editor";
import { ActionMenuItems } from "@/components/action-context-menu";
import { usePins } from "@/components/workspace-pins";
import { useExperimentals } from "@/components/experimentals";
import { autocompletion, completionKeymap } from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  isolateHistory,
  redo,
  undo
} from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import {
  bracketMatching,
  indentOnInput,
  indentUnit
} from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { yamlFrontmatter } from "@codemirror/lang-yaml";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import {
  Compartment,
  EditorSelection,
  EditorState,
  Transaction
} from "@codemirror/state";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
import {
  Cancel01Icon,
  Copy01Icon,
  Edit02Icon,
  FolderMoveToIcon,
  FolderSyncIcon,
  GitPullRequestIcon,
  HistoryIcon,
  Layout2ColumnIcon,
  MoreHorizontalIcon,
  PaintBrush01Icon,
  Settings01Icon,
  Share01Icon,
  Tag01Icon,
  ViewIcon
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { PluginView, switchPlugin, usePlugins } from "./plugin-host";
import { noteView, viewTitle } from "./plugin-ui";
import { getDocumentTheme, useDocumentTheme } from "@/lib/document-theme";
import * as React from "react";
import { toast } from "sonner";

import { actions } from "@/lib/actions";
import { editorShortcut } from "@/lib/actions/shortcuts";
import { openGitSyncUi } from "@/lib/git-sync-bridge";
import type { NoteGitSync } from "@/lib/git-sync-types";
import { NOTE_MD_SURFACE } from "@/lib/markdown-html";
import { orderedListIndentKeymap } from "@/lib/markdown-ordered-lists";
import { markdownEmojiCompletion } from "@/lib/markdown-emoji-menu";
import {
  slashMenuPickDocument,
  slashMenuLanguageData,
  slashCommandPlaceholder,
  slashMenuOpenImage
} from "@/lib/markdown-slash-menu";
import { scrubCustomCss } from "@/lib/note-custom-css";
import { maxNoteTags, normalizeNoteTag } from "@/lib/note-tags";
import {
  collabSourceExtensions,
  richRemoteCompartment,
  richRemoteExtensions
} from "@/lib/collab/editor";
import {attachRoom} from "@/lib/plugins/rooms"
import {bindProvider} from "@/lib/collab/extension"
import { peersFromAwareness, subscribeAwareness } from "@/lib/collab/presence";
import {
  connectCollabSession,
  type CollabPeer,
  type CollabSession
} from "@/lib/collab/provider";
import { editorSourceStyle } from "@/lib/editor-appearance";
import { syntaxExtension } from "@/lib/plugins/syntax";
import { registerNoteUi, setEditorBridge } from "@/lib/editor-bridge";
import {
  beginImageDrop,
  finishImageDrop,
  imageDropHandlers,
  imageDropPositions
} from "@/lib/editor-image-drop";
import {
  editorWritingTheme,
  richEditorExtensions,
  sourceEditorExtensions,
  type LineNumberClick
} from "@/lib/editor-extensions";
import { sourceEditorKeymap } from "@/lib/editor-keymaps";
import {
  editorCursorStatus,
  type EditorCursorStatus
} from "@/lib/editor-status";
import { lineFromHash } from "@/lib/editor-line-links";
import { linkedEditors, type EditorPane } from "@/lib/linked-editors";
import { noteTitleFromMarkdown, untitledNoteTitle } from "@/lib/note-title";
import {
  canonicalNotePublicPath,
  publicationSite,
  publicFolderPath
} from "@/lib/paths";
import {
  defaultPersonalAppearance,
  type EditorPreferences,
  type PersonalAppearance
} from "@/lib/personal-appearance";
import { hasQuickNoteText } from "@/lib/quick-note";
import { todoEnterKeymap } from "@/lib/todo-enter";
import { todoWidget } from "./todo-widget";
import type { Person } from "@/lib/todos";
import { useMentions, mentionWidgets } from "./mentions";
import { smartTableWidget } from "@/components/smart-table-widget";
import { richMarkdown } from "@/lib/rich-markdown";
import { safeNextPath } from "@/lib/slug";
import { connectSplitScroll } from "@/lib/split-scroll";
import type {
  Access,
  FolderRecord,
  PublicationCommentAudience,
  ShareView
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  editorViewLabels,
  isEditingView,
  type ViewMode
} from "@/lib/view-mode";
import { useOptionalPersonalAppearance } from "@/components/app-appearance";
import { CollabPresence } from "@/components/collab-presence";
import { FolderTrail } from "@/components/folder-trail";
import { LineEditHistory } from "@/components/line-edit-history";
import {
  LineNumberMenu,
  type LineNumberMenuState
} from "@/components/line-number-menu";
import { MarkdownView } from "@/components/markdown-view";
import { EditorStatusBar } from "@/components/editor-status-bar";
import { NoteCustomCssDialog } from "@/components/note-custom-css-dialog";
import { NoteFormatToolbar } from "@/components/note-format-toolbar";
import { NoteImageDialog } from "@/components/note-image-dialog";
import { NoteSurfaceStyles } from "@/components/note-surface-styles";
import { NoteVersionHistory } from "@/components/note-version-history";
import {
  NoteAuthorDialog,
  noteSharePath,
  type NoteAuthorTab,
  type NoteSettings,
  type NoteSettingsPatch
} from "@/components/note-author-dialogs";
import { NotePanes } from "@/components/note-panes";
import { SlideView } from "@/components/slide-view";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger
} from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const desktopQuery = "(min-width: 48rem)";
const subscribeDesktop = (onChange: () => void) => {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const getDesktop = () => window.matchMedia(desktopQuery).matches;

const settingsCompartment = new Compartment();
const sourceKeymapCompartment = new Compartment();
const richSettingsCompartment = new Compartment();
const mentionCompartment = new Compartment();
const richLanguageCompartment = new Compartment();
const sourceCollabCompartment = new Compartment();
const richCollabCompartment = new Compartment();

const actionKeymap = [
  actions.file.save,
  ...Object.values(actions.edit)
].flatMap((action) =>
  (action.shortcut ?? []).flatMap((binding) => {
    const key = editorShortcut(binding);
    if (!key) return [];
    return [
      {
        key,
        preventDefault: true,
        run: () => {
          if (!action.enabled()) return false;
          void action();
          return true;
        }
      }
    ];
  })
);

const NoteTags = ({
  tags,
  availableTags,
  draft,
  onDraft,
  onAdd,
  onRemove,
  inWorkspaceHeader
}: {
  tags: string[];
  availableTags: string[];
  draft: string;
  onDraft: (value: string) => void;
  onAdd: (tag?: string) => void;
  onRemove: (tag: string) => void;
  inWorkspaceHeader: boolean;
}) => {
  const search = draft.trim().toLowerCase();
  const available = availableTags.filter(
    (tag) =>
      !tags.includes(tag) &&
      (!search || tag.toLowerCase().includes(search))
  );
  const canAddMore = tags.length < maxNoteTags;
  const existingMatch = available.find((tag) => tag.toLowerCase() === search);
  const newTag = normalizeNoteTag(draft);
  const canCreate =
    canAddMore &&
    Boolean(newTag) &&
    !existingMatch &&
    !tags.some(
      (tag) => tag.toLowerCase() === search || tag.toLowerCase() === newTag
    ) &&
    !availableTags.some(
      (tag) => tag.toLowerCase() === search || tag.toLowerCase() === newTag
    );

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "min-w-0 shrink-0 gap-1.5 rounded-full px-2.5",
              inWorkspaceHeader
                ? cn(
                    "bg-sidebar-accent px-2",
                    tags.length ? "text-foreground" : "text-muted-foreground"
                  )
                : tags.length
                  ? "bg-workspace-chip text-foreground"
                  : "bg-workspace-tile text-muted-foreground"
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
            <span className="hidden max-w-24 truncate text-xs @sm:inline">
              {tags[0]}
            </span>
            {tags.length > 1 ? (
              <span className="hidden text-[11px] tabular-nums text-muted-foreground @sm:inline">
                +{tags.length - 1}
              </span>
            ) : null}
          </>
        ) : null}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex max-h-[min(24rem,var(--available-height))] w-72 max-w-[calc(100vw-2rem)] flex-col gap-3 p-3"
      >
        <PopoverTitle>Tags</PopoverTitle>
        <form
          className="flex shrink-0 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (existingMatch) onAdd(existingMatch);
            else if (canCreate) onAdd(newTag);
          }}
        >
          <Input
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            placeholder="Search or create a tag"
            aria-label="Search or create a tag"
            className="h-7 min-w-0"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!existingMatch && !canCreate}
          >
            {existingMatch ? "Add" : "Create"}
          </Button>
        </form>
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain">
          {tags.length ? (
            <div role="group" aria-label="Selected tags">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Selected ({tags.length})
              </p>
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
                      <HugeiconsIcon
                        icon={Cancel01Icon}
                        className="size-3 shrink-0"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No tags selected.</p>
          )}
          {available.length ? (
            <div role="group" aria-label="Available tags">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Available tags
              </p>
              <ul className="space-y-0.5">
                {available.map((tag) => (
                  <li key={tag}>
                    <button
                      type="button"
                      disabled={!canAddMore}
                      onClick={() => onAdd(tag)}
                      className="flex w-full min-w-0 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:opacity-50"
                    >
                      <span className="truncate">{tag}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {!canAddMore ? (
            <p className="text-xs text-muted-foreground">
              Remove a tag before adding another. The limit is {maxNoteTags}.
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
};

const primaryViews = [
  { action: actions.view.editor, mode: "editor", icon: Edit02Icon },
  { action: actions.view.split, mode: "split", icon: Layout2ColumnIcon },
  { action: actions.view.preview, mode: "preview", icon: ViewIcon }
] as const;

const overflowViews = [
  { action: actions.view.book, mode: "book" },
  { action: actions.view.slide, mode: "slide" }
] as const;

type NoteEdits = { content: string; title: string | undefined; tags: string[] };
type SaveResponse = {
  revision: number;
  tags?: string[];
  customCss?: string;
} & Partial<NoteSettings>;

class RevisionConflict extends Error {}

const readSaveResponse = async (response: Response) => {
  const data = (await response.json().catch(() => null)) as
    (SaveResponse & { error?: string }) | null;
  if (response.status === 409) {
    throw new RevisionConflict(
      data?.error ?? "This note changed somewhere else."
    );
  }
  if (!response.ok || !data || !Number.isInteger(data.revision)) {
    throw new Error(data?.error ?? "Could not save the note. Try again.");
  }
  return data;
};

const hasSettings = (data: SaveResponse): data is SaveResponse & NoteSettings =>
  data.shareSlug !== undefined &&
  data.publicPath !== undefined &&
  data.workspaceNotePath !== undefined;

const noteHeaders = (shareContext?: string): HeadersInit => ({
  "content-type": "application/json",
  ...(shareContext ? { "x-backtick-share": shareContext } : {})
});

export const NoteEditor = ({
  people,
  noteId,
  initialTitle,
  initialAutoTitle,
  initialContent,
  initialCustomCss = "",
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
  sharedAccessKey,
  availableTags = [],
  gitSync: initialGitSync
}: {
  noteId: string;
  initialTitle: string;
  initialAutoTitle: boolean;
  initialContent: string;
  initialCustomCss?: string;
  initialTags: string[];
  availableTags?: string[];
  initialRevision: number;
  shareSlug: string | null;
  shareView: ShareView;
  readPermission: Access;
  writePermission: Access;
  commentsEnabled: boolean;
  published: boolean;
  publicationSlug: string | null;
  publicationDescription: string;
  publicationCover: string | null;
  publicationTopics: string[];
  publicationCommentsEnabled?: boolean;
  publicationTitle?: string;
  publicationIndexable?: boolean;
  publicationShowAuthor?: boolean;
  publicationShowTopics?: boolean;
  publicationCommentAudience?: PublicationCommentAudience;
  authorName?: string;
  publicPath?: string | null;
  shareContext?: string;
  uploadOrigin?: string;
  imageUploadLimitMb: number;
  sharedEditorPreferences?: PersonalAppearance;
  folders: FolderRecord[];
  folderId: string | null;
  quickNote?: boolean;
  initialAuthorTab?: NoteAuthorTab;
  canManage: boolean;
  people?: Person[];
  workspace?: { slug: string; name: string };
  sharedAccessKey?: string;
  gitSync?: NoteGitSync;
}) => {
  const sourceHost = React.useRef<HTMLDivElement>(null);
  const richHost = React.useRef<HTMLDivElement>(null);
  const comments = useComments();
  const sourceView = React.useRef<EditorView | null>(null);
  const richView = React.useRef<EditorView | null>(null);
  const lastActivePane = React.useRef<EditorPane>("source");
  const splitScroll = React.useRef<ReturnType<
    typeof connectSplitScroll
  > | null>(null);
  const imagePickerView = React.useRef<EditorView | null>(null);
  const openImageDialogRef = React.useRef<(view?: EditorView | null) => void>(
    () => undefined
  );
  const [imageDialogOpen, setImageDialogOpen] = React.useState(false);
  const resolvedTheme = useDocumentTheme();
  const desktop = React.useSyncExternalStore(
    subscribeDesktop,
    getDesktop,
    () => true
  );
  const appearance = useOptionalPersonalAppearance();
  const [sessionPrefs, setSessionPrefs] = React.useState<
    Partial<EditorPreferences>
  >({});
  const accountPreferences = appearance?.preferences;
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
    editorSmartPaste,
    editorSmartTables = true,
    editorShowToolbar,
    editorRelativeLineNumbers,
    editorIndentStyle,
    editorTabSize,
    editorKeymap
  } = {
    ...(accountPreferences ??
      sharedEditorPreferences ??
      defaultPersonalAppearance),
    ...(appearance ? {} : sessionPrefs)
  };
  const defaultEditorView = desktop
    ? defaultDesktopEditorView
    : defaultMobileEditorView;
  // Both note routes key the editor by note ID, so a manual view change only lasts until the note closes.
  const [persisted, setPersisted] = React.useState(initialRevision > 0);
  const plugins = usePlugins();
  const pluginId = useSearchParams()?.get("plugin");
  const views =
    workspace && persisted && plugins.slug === workspace.slug
      ? plugins.items.filter((p) => p.active && p.m.view && noteView(p.m))
      : [];
  const plugin = views.find((p) => p.m.id === pluginId);
  const [selectedMode, selectMode] = React.useState<ViewMode>();
  const setViewMode = React.useCallback((next: ViewMode) => {
    switchPlugin();
    selectMode(next);
  }, []);
  const mode = plugin ? "plugin" : selectedMode ?? defaultEditorView;
  const modeRef = React.useRef<ViewMode | "plugin">(mode);
  React.useLayoutEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const appEditorTheme = editorTheme === "app" ? resolvedTheme : undefined;
  const matchedTextSize = editorFontSize === "app" ? textSize : undefined;
  const editorOptions = React.useMemo(
    () => ({
      editorTheme,
      editorLineNumbers,
      editorLineWrap,
      editorHighlightActiveLine,
      editorSpellcheck,
      editorSmartPaste,
      editorShowToolbar,
      editorRelativeLineNumbers,
      editorIndentStyle,
      editorTabSize
    }),
    [
      editorTheme,
      editorLineNumbers,
      editorLineWrap,
      editorHighlightActiveLine,
      editorSpellcheck,
      editorSmartPaste,
      editorShowToolbar,
      editorRelativeLineNumbers,
      editorIndentStyle,
      editorTabSize
    ]
  );
  const [cursorStatus, setCursorStatus] = React.useState<EditorCursorStatus>({
    line: 1,
    column: 1,
    lines: 1,
    length: 0,
    tabSize: editorTabSize,
    indentStyle: editorIndentStyle
  });
  const reportCursor = React.useEffectEvent((view: EditorView) => {
    setCursorStatus(editorCursorStatus(view.state));
  });
  const patchEditorPreferences = React.useCallback(
    (patch: Partial<EditorPreferences>) => {
      if (appearance) {
        void appearance.save(patch).catch((error: unknown) => {
          toast(
            error instanceof Error
              ? error.message
              : "Could not save your editor settings."
          );
        });
        return;
      }
      setSessionPrefs((current) => ({ ...current, ...patch }));
    },
    [appearance]
  );
  const [lineMenu, setLineMenu] = React.useState<LineNumberMenuState | null>(
    null
  );
  const [lineHistory, setLineHistory] =
    React.useState<LineNumberMenuState | null>(null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [collabPeers, setCollabPeers] = React.useState<CollabPeer[]>([]);
  const [collabLocal, setCollabLocal] = React.useState<CollabPeer | null>(null);
  const collabSession = React.useRef<CollabSession | null>(null);
  // Stays true after the session is destroyed on unmount so the exit flush still
  // treats content as collab-managed (avoids a false revision conflict toast).
  const collabManagedRef = React.useRef(false);
  const openLineMenu = React.useEffectEvent((click: LineNumberClick) => {
    setLineMenu(click);
  });
  const currentEditorExtensions = React.useEffectEvent(() =>
    sourceEditorExtensions(
      editorOptions,
      appEditorTheme ?? getDocumentTheme(),
      {
        onClick: openLineMenu
      }
    )
  );
  const currentRichSettings = React.useEffectEvent(() =>
    richEditorExtensions(editorOptions)
  );
  const activePane = React.useCallback((): EditorPane => {
    const mode = modeRef.current;
    return mode === "preview"
      ? "rich"
      : mode === "editor"
        ? "source"
        : lastActivePane.current;
  }, []);
  const activeEditor = React.useCallback(
    () => (activePane() === "rich" ? richView.current : sourceView.current),
    [activePane]
  );
  const isEditorMounted = React.useCallback(
    (view: EditorView) =>
      view === richView.current || view === sourceView.current,
    []
  );
  const showCollabCursorsOn = React.useEffectEvent((pane: EditorPane) => {
    lastActivePane.current = pane;
    const session = collabSession.current;
    const source = sourceHost.current;
    const rich = richHost.current;
    const richEditor = richView.current;
    if (!source || !rich) return;
    if (pane === "source") {
      source.dataset.collabCursors = "true";
      delete rich.dataset.collabCursors;
      if (session && richEditor) {
        richEditor.dispatch({ effects: richRemoteCompartment.reconfigure([]) });
      }
      return;
    }
    rich.dataset.collabCursors = "true";
    delete source.dataset.collabCursors;
    if (session && richEditor) {
      richEditor.dispatch({
        effects: richRemoteCompartment.reconfigure(
          richRemoteExtensions(session)
        )
      });
    }
  });
  const { notePins } = usePins();
  const { github, todos } = useExperimentals();
  const { refresh, replace } = useRouter();
  const workspaceSlug = workspace?.slug;
  const {open:openInternal,dialog:internalDialog}=useInternalLinks(noteId,shareContext);
  const initialManualTitle = initialAutoTitle ? undefined : initialTitle;
  const [manualTitle, setManualTitle] = React.useState(initialManualTitle);
  const [content, setContent] = React.useState(initialContent);
  const title = React.useMemo(
    () => manualTitle ?? noteTitleFromMarkdown(content),
    [content, manualTitle]
  );
  const [tags, setTags] = React.useState(initialTags);
  const [tagDraft, setTagDraft] = React.useState("");

  const [status, setStatus] = React.useState(
    initialRevision > 0 ? "Saved" : "Draft"
  );
  const [authorDialog, setAuthorDialog] = React.useState<NoteAuthorTab | null>(
    initialAuthorTab ?? null
  );
  const [customCss, setCustomCss] = React.useState(
    scrubCustomCss(initialCustomCss)
  );
  const [customCssOpen, setCustomCssOpen] = React.useState(false);
  const [savedSettings, setSavedSettings] = React.useState<NoteSettings | null>(
    null
  );
  const previousMode = React.useRef(mode);
  const revisionRef = React.useRef(initialRevision);
  const shareContextRef = React.useRef(shareContext);
  const contentRef = React.useRef(initialContent);
  const manualTitleRef = React.useRef(initialManualTitle);
  const tagsRef = React.useRef(initialTags);
  const lastSaved = React.useRef<NoteEdits>({
    content: initialContent,
    title: initialManualTitle,
    tags: initialTags
  });
  const pendingCreation = React.useRef<NoteEdits | null>(null);
  const saveQueue = React.useRef<Promise<void>>(Promise.resolve());
  const saving = React.useRef<Promise<number> | null>(null);
  const imageUploads = React.useRef(new Set<Promise<void>>());
  const timer = React.useRef<number | null>(null);
  const canManage = canManageSavedNote && persisted;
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
    publicPath:
      publicPath === undefined
        ? canonicalNotePublicPath(folders, {
            id: noteId,
            folderId,
            published,
            publicationSlug
          })
        : publicPath,
    workspaceNotePath: workspaceSlug
      ? `/w/${workspaceSlug}/note/${noteId}`
      : null
  };
  const sharePath = settings.shareSlug
    ? noteSharePath(settings.shareSlug)
    : undefined;
  const assetContext =
    shareContext && (savedSettings ? savedSettings.shareSlug : shareContext);
  const assetQuery = assetContext
    ? `share=${encodeURIComponent(assetContext.startsWith("grant:") ? assetContext+"/"+noteId : assetContext)}`
    : persisted
      ? `note=${encodeURIComponent(noteId)}`
      : undefined;
  const mentions = useMentions(people);
  const currentMentions = React.useEffectEvent(() => mentions.extension);
  const todoCommands = React.useEffectEvent(() => todos && Boolean(people));
  const currentRichLanguage = React.useEffectEvent(() =>
    [mentionWidgets(people), richMarkdown({ assetQuery, uploadOrigin,
      tableWidget: editorSmartTables ? smartTableWidget : undefined,
      listItemWidget: todos && people ? (source, from) => todoWidget(source, from, people) : undefined
    })]
  );
  const site = authorDialog ? publicationSite(folders, folderId) : undefined;
  const publicationPrefix = `${(site && folderId && publicFolderPath(folders, site, folderId)) || "/p"}/`;

  const enqueueSave = React.useCallback(<T,>(run: () => Promise<T>) => {
    const operation = saveQueue.current.then(run);
    saveQueue.current = operation.then(
      () => undefined,
      () => undefined
    );
    return operation;
  }, []);

  const acceptSave = React.useCallback(
    (data: SaveResponse) => {
      revisionRef.current = data.revision;
      if (canManageSavedNote && hasSettings(data)) setSavedSettings(data);
    },
    [canManageSavedNote]
  );

  const refreshRevision = React.useCallback(async () => {
    const response = await fetch(`/api/notes/${noteId}/state`, {
      headers: noteHeaders(shareContextRef.current)
    });
    if (!response.ok) return revisionRef.current;
    const data = (await response.json()) as { revision: number };
    if (Number.isInteger(data.revision)) revisionRef.current = data.revision;
    return revisionRef.current;
  }, [noteId]);

  const saveEdits = React.useCallback(async () => {
    while (true) {
      const creating = revisionRef.current === 0;
      // collabManagedRef covers the unmount race where the session is cleared
      // before the exit flush runs; content is still owned by the collab server.
      const live =
        (Boolean(collabSession.current) || collabManagedRef.current) &&
        !creating;
      const edits = pendingCreation.current ?? {
        content: contentRef.current,
        title: manualTitleRef.current,
        tags: tagsRef.current
      };
      if (creating) {
        if (!workspaceSlug || !hasQuickNoteText(edits.content, edits.title)) {
          setStatus("Draft");
          return revisionRef.current;
        }
        pendingCreation.current = edits;
      } else if (live) {
        // Content is persisted by the collaboration server; only sync title/tags here.
        if (
          edits.title === lastSaved.current.title &&
          edits.tags === lastSaved.current.tags
        ) {
          setStatus("Saved");
          return await refreshRevision();
        }
      } else if (
        edits.content === lastSaved.current.content &&
        edits.title === lastSaved.current.title &&
        edits.tags === lastSaved.current.tags
      ) {
        setStatus("Saved");
        return revisionRef.current;
      }
      setStatus(live ? "Syncing" : "Saving");
      if (live) await refreshRevision();
      const body = JSON.stringify({
        ...(live ? { title: edits.title, tags: edits.tags } : edits),
        ...(creating
          ? { workspace: workspaceSlug }
          : { revision: revisionRef.current })
      });
      const response = await fetch(`/api/notes/${noteId}`, {
        method: creating ? "POST" : "PATCH",
        headers: noteHeaders(shareContextRef.current),
        body,
        keepalive: new Blob([body]).size <= 64 * 1024
      });
      if (
        creating &&
        !response.ok &&
        response.status < 500 &&
        response.status !== 409
      ) {
        pendingCreation.current = null;
      }
      const data = await readSaveResponse(response);
      acceptSave(data);
      lastSaved.current = edits;
      pendingCreation.current = null;
      if (creating) {
        setPersisted(true);
        const url = new URL(window.location.href);
        if (
          url.pathname === `/w/${workspaceSlug}/note/${noteId}` &&
          url.searchParams.get("draft") === "quick"
        ) {
          url.searchParams.delete("draft");
          window.history.replaceState(null, "", url);
        }
        refresh();
      }
    }
  }, [acceptSave, noteId, refresh, refreshRevision, workspaceSlug]);

  const reportEditSaveError = React.useCallback((error: unknown) => {
    if (error instanceof RevisionConflict) {
      setStatus("Out of date");
      toast(
        "This note changed somewhere else. Copy your text before reloading."
      );
    } else {
      setStatus("Not saved");
    }
  }, []);

  const flush = React.useCallback(() => {
    if (saving.current) return saving.current;
    saving.current = enqueueSave(saveEdits)
      .catch((error: unknown) => {
        reportEditSaveError(error);
        return revisionRef.current;
      })
      .finally(() => {
        saving.current = null;
      });
    return saving.current;
  }, [enqueueSave, reportEditSaveError, saveEdits]);

  const saveSettings = (patch: NoteSettingsPatch) =>
    enqueueSave(async () => {
      // Both writes must use the exact revision left by the preceding write.
      let revision: number;
      try {
        // Include Markdown inserted by uploads started before the modal opened.
        while (imageUploads.current.size)
          await Promise.all(imageUploads.current);
        revision = await saveEdits();
      } catch (error) {
        reportEditSaveError(error);
        if (error instanceof RevisionConflict) {
          throw new Error(
            "This note changed somewhere else. Copy your unsaved edits before reloading.",
            { cause: error }
          );
        }
        const details = error instanceof Error ? ` ${error.message}` : "";
        throw new Error(
          `Save the note before changing these settings.${details}`,
          { cause: error }
        );
      }
      const currentShareContext = shareContextRef.current;
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: noteHeaders(currentShareContext),
        body: JSON.stringify({ ...patch, revision })
      });
      const data = await readSaveResponse(response).catch((error: unknown) => {
        if (error instanceof RevisionConflict) setStatus("Out of date");
        throw error;
      });
      acceptSave(data);
      if (!hasSettings(data))
        throw new Error("The server did not return the saved settings.");
      if (data.tags) {
        if (lastSaved.current.tags === tagsRef.current) {
          tagsRef.current = data.tags;
          setTags(data.tags);
        }
        lastSaved.current = { ...lastSaved.current, tags: data.tags };
      }

      if (currentShareContext && patch.share) {
        // Future requests must not send a revoked edit-link context while navigation is pending.
        shareContextRef.current =
          data.shareView === "edit" ? (data.shareSlug ?? undefined) : undefined;
        if (data.shareSlug !== currentShareContext) {
          setAuthorDialog(null);
          const workspacePath = safeNextPath(data.workspaceNotePath);
          replace(
            data.shareSlug
              ? noteSharePath(data.shareSlug)
              : (workspacePath ?? "/"),
            { scroll: false }
          );
          return data;
        }
      }
      refresh();
      return data;
    });

  const schedule = React.useCallback(() => {
    setStatus("Unsaved");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      void flush();
    }, 700);
  }, [flush]);

  const uploadImage = React.useCallback(
    async (file: File) => {
      const body = new FormData();
      body.set("file", file);
      if (revisionRef.current > 0) body.set("noteId", noteId);
      else body.set("draftNoteId", noteId);
      if (shareContextRef.current)
        body.set("shareSlug", shareContextRef.current);
      const response = await fetch("/api/uploads", { method: "POST", body });
      const data = (await response.json().catch(() => null)) as {
        url?: string;
        error?: string;
      } | null;
      if (!response.ok || !data?.url) {
        throw new Error(data?.error ?? "The image was not uploaded.");
      }
      return data.url;
    },
    [noteId]
  );

  const trackImageUpload = React.useCallback((upload: Promise<void>) => {
    const pending = imageUploads.current;
    const operation = upload
      .catch((error: unknown) => {
        toast(
          error instanceof Error ? error.message : "The image was not uploaded."
        );
      })
      .finally(() => {
        pending.delete(operation);
      });
    pending.add(operation);
  }, []);

  React.useEffect(() => {
    registerNoteUi({
      noteId,
      viewMode: mode,
      setViewMode,
      overlayOpen: authorDialog !== null || imageDialogOpen,
      sharePath: canManage ? sharePath : undefined,
      openShare: canManage ? () => setAuthorDialog("share") : undefined,
      openPublish: canManage ? () => setAuthorDialog("publish") : undefined,
      flush
    });
    return () => registerNoteUi(null);
  }, [
    authorDialog,
    canManage,
    flush,
    imageDialogOpen,
    mode,
    setViewMode,
    noteId,
    sharePath
  ]);

  React.useEffect(() => {
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", saveWhenHidden);
      if (timer.current) window.clearTimeout(timer.current);
      void flush();
    };
  }, [flush, noteId]);

  React.useEffect(() => {
    if (!github || !workspace || !initialGitSync?.autoSync || initialGitSync.conflict) return;
    let cancelled = false;
    void import("@/lib/server/git-sync-actions").then(({ runNoteGitPull }) =>
      runNoteGitPull(workspace.slug, noteId).then((result) => {
        if (cancelled || result.ok) return;
        if ("conflict" in result && result.conflict) {
          openGitSyncUi({ type: "note-conflict", noteId });
          toast(result.error);
        }
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [github, initialGitSync?.autoSync, initialGitSync?.conflict, noteId, workspace]);

  React.useEffect(() => {
    if (!sourceHost.current || !richHost.current) return;
    let cancelled = false;
    let session: CollabSession | null = null;
    let unsubscribeAwareness: (() => void) | null = null;
    let sourceEditor: EditorView | null = null;
    let richEditor: EditorView | null = null;

    const wrap = (before: string, after = before) => {
      const view = activeEditor();
      if (!view) return;
      view.dispatch(
        view.state.changeByRange((range) => {
          const text = view.state.sliceDoc(range.from, range.to);
          return {
            changes: {
              from: range.from,
              to: range.to,
              insert: before + text + after
            },
            range: EditorSelection.range(
              range.from + before.length,
              range.from + before.length + text.length
            )
          };
        })
      );
    };
    const prefixLines = (prefix: string) => {
      const view = activeEditor();
      if (!view) return;
      const state = view.state;
      const start = state.doc.lineAt(state.selection.main.from).number;
      const end = state.doc.lineAt(state.selection.main.to).number;
      const changes = [];
      for (let number = start; number <= end; number += 1) {
        const line = state.doc.line(number);
        if (prefix === "## ") {
          const plain = line.text.replace(/^#{1,6}\s+/, "");
          changes.push({
            from: line.from,
            to: line.to,
            insert: line.text.startsWith("## ") ? plain : `## ${plain}`
          });
        } else if (line.text.startsWith(prefix)) {
          changes.push({
            from: line.from,
            to: line.from + prefix.length,
            insert: ""
          });
        } else {
          changes.push({ from: line.from, to: line.from, insert: prefix });
        }
      }
      view.dispatch({ changes });
    };
    const insert = (text: string) => {
      const view = activeEditor();
      if (view) view.dispatch(view.state.replaceSelection(text));
    };

    if (cancelled || !sourceHost.current || !richHost.current) return;

    const linked = linkedEditors((markdown) => {
      contentRef.current = markdown;
      setContent(markdown);
      splitScroll.current?.invalidate();
      if (!collabSession.current && !collabManagedRef.current) schedule();
      else {
        // Keep lastSaved aligned so a non-live flush after teardown is a no-op.
        lastSaved.current = { ...lastSaved.current, content: markdown };
        setStatus("Live");
      }
    });
    const common = [
      mentionCompartment.of(currentMentions()),
      ...(comments ? commentExtensions(comments) : []),
      syntaxExtension,
      drawSelection(),
      indentOnInput(),
      bracketMatching(),
      autocompletion(),
      slashMenuOpenImage.of((view) => openImageDialogRef.current(view)),
      slashMenuPickDocument.of(view=>{void openInternal(undefined,view)}),
      slashMenuLanguageData(todoCommands),
      EditorState.languageData.of(() => [{ autocomplete: markdownEmojiCompletion }]),
      slashCommandPlaceholder,
      highlightSelectionMatches(),
      EditorView.updateListener.of((update) => {
        if (
          update.docChanged ||
          update.selectionSet ||
          update.focusChanged ||
          update.startState.tabSize !== update.state.tabSize ||
          update.startState.facet(indentUnit) !== update.state.facet(indentUnit)
        ) {
          reportCursor(update.view);
        }
      }),
      editorWritingTheme,
      imageDropPositions,
      imageDropHandlers((target, position, files) => {
        const drop = Symbol();
        target.dispatch(beginImageDrop(drop, position));
        trackImageUpload(
          (async () => {
            const urls: string[] = [];
            for (const file of files) {
              if (!isEditorMounted(target)) return;
              try {
                const url = await uploadImage(file);
                urls.push(uploadOrigin ? new URL(url, uploadOrigin).href : url);
              } catch (error) {
                if (isEditorMounted(target)) {
                  toast(
                    error instanceof Error
                      ? error.message
                      : "The image was not uploaded."
                  );
                }
              }
            }
            if (isEditorMounted(target))
              target.dispatch(finishImageDrop(target.state, drop, urls));
          })()
        );
      }),
      EditorView.updateListener.of((update) => {
        if (update.geometryChanged) splitScroll.current?.invalidate();
      })
    ];
    const todoEnter = todoEnterKeymap(todoCommands);
    const sharedKeys = [
      ...orderedListIndentKeymap,
      ...completionKeymap,
      ...actionKeymap,
      ...defaultKeymap
    ];
    // Paint immediately with local content; collaboration upgrades in the background.
    const source = EditorState.create({
      doc: contentRef.current,
      extensions: [
        common,
        // Modal keymaps must precede default/search bindings.
        sourceKeymapCompartment.of(sourceEditorKeymap(editorKeymap)),
        sourceCollabCompartment.of([history(), keymap.of(historyKeymap)]),
        todoEnter,
        yamlFrontmatter({ content: markdown({ codeLanguages: languages }) }),
        keymap.of([...sharedKeys, ...searchKeymap]),
        EditorView.contentAttributes.of({ "aria-label": "Markdown editor" }),
        settingsCompartment.of(currentEditorExtensions())
      ]
    });
    const rich = EditorState.create({
      doc: source.doc,
      extensions: [
        common,
        richLinks(openInternal),
        richSettingsCompartment.of(currentRichSettings()),
        todoEnter,
        richLanguageCompartment.of(currentRichLanguage()),
        EditorView.contentAttributes.of({
          "aria-label": "Visual Markdown editor"
        }),
        keymap.of([...sharedKeys, ...searchKeymap]),
        richCollabCompartment.of([
          keymap.of(
            historyKeymap.flatMap((binding) => {
              const command =
                binding.run === undo
                  ? undo
                  : binding.run === redo
                    ? redo
                    : undefined;
              return command
                ? [
                    {
                      ...binding,
                      run: () => {
                        linked.history(command, "rich");
                        return true;
                      }
                    }
                  ]
                : [];
            })
          ),
          EditorView.domEventHandlers({
            beforeinput(event) {
              const command =
                event.inputType === "historyUndo"
                  ? undo
                  : event.inputType === "historyRedo"
                    ? redo
                    : null;
              if (!command) return false;
              linked.history(command, "rich");
              return true;
            }
          })
        ]),
        richRemoteCompartment.of([])
      ]
    });
    sourceEditor = new EditorView({
      state: source,
      parent: sourceHost.current,
      dispatchTransactions: (transactions) =>
        linked.dispatch("source", transactions)
    });
    richEditor = new EditorView({
      state: rich,
      parent: richHost.current,
      dispatchTransactions: (transactions) =>
        linked.dispatch("rich", transactions)
    });
    linked.attach(sourceEditor, richEditor);
    const detachComments = comments && connectComments(comments, [sourceEditor, richEditor]);
    sourceView.current = sourceEditor;
    richView.current = richEditor;
    reportCursor(sourceEditor);
    showCollabCursorsOn("source");
    const hashLine = lineFromHash(window.location.hash);
    if (hashLine && hashLine <= sourceEditor.state.doc.lines) {
      const line = sourceEditor.state.doc.line(hashLine);
      sourceEditor.dispatch({
        selection: EditorSelection.range(line.from, line.to),
        effects: EditorView.scrollIntoView(line.from, { y: "center" })
      });
    }
    setEditorBridge({
      read: () => activeEditor()?.state.doc.toString(),
      edit: (base, changes) => {
        const view = activeEditor();
        if (!view || view.state.readOnly || view.state.doc.toString() !== base)
          throw Error("Document changed. Reload this view.");
        view.dispatch({ changes });
      },
      noteId,
      wrap,
      prefixLines,
      insert,
      undo: () => {
        if (collabSession.current) collabSession.current.undoManager.undo();
        else linked.history(undo, activePane());
      },
      redo: () => {
        if (collabSession.current) collabSession.current.undoManager.redo();
        else linked.history(redo, activePane());
      },
      focus: () => activeEditor()?.focus(),
      openImage: () => openImageDialogRef.current(activeEditor())
    });

    collabManagedRef.current = false;
    const controller=new AbortController()
    const attachCollab = async () => {
      if (!(persisted || revisionRef.current > 0)) return;
      if(!sourceEditor||!richEditor)return
      if(await bindProvider(noteId,shareContextRef.current,sourceEditor,richEditor,controller.signal)){
       if(!cancelled){collabManagedRef.current=true;setStatus("Live")}
       return
      }
      session = await connectCollabSession(noteId, shareContextRef.current);
      if (cancelled || !session || !sourceEditor || !richEditor) {
        session?.destroy();
        return;
      }
      await session.whenSynced;
      if (cancelled || !sourceEditor || !richEditor) {
        session.destroy();
        return;
      }
      if (!session.provider.isSynced) {
        // WebSocket never came up — keep the local editor responsive.
        session.destroy();
        return;
      }
      controller.signal.addEventListener("abort",attachRoom(noteId,session),{once:true});
      collabSession.current = session;
      collabManagedRef.current = true;
      setCollabLocal(session.local);
      const refreshPeers = () =>
        setCollabPeers(
          peersFromAwareness(session!.awareness, session!.local.id)
        );
      refreshPeers();
      unsubscribeAwareness = subscribeAwareness(
        session.awareness,
        refreshPeers
      );

      // Never seed Y.Text from the editor: concurrent inserts (or a reconnect that
      // still holds prior CRDT items) duplicate the whole note. The collab server
      // hydrates from stored Yjs state or Markdown.
      const local = sourceEditor.state.doc.toString();
      const live = session.ytext.toString();
      if (live !== local) {
        sourceEditor.dispatch({
          changes: { from: 0, to: local.length, insert: live },
          annotations: Transaction.addToHistory.of(false)
        });
        contentRef.current = live;
        setContent(live);
        lastSaved.current = { ...lastSaved.current, content: live };
      }

      const readOnly = session.canWrite ? [] : [EditorState.readOnly.of(true)];
      sourceEditor.dispatch({
        effects: sourceCollabCompartment.reconfigure([
          ...collabSourceExtensions(session),
          ...readOnly
        ])
      });
      richEditor.dispatch({
        effects: richCollabCompartment.reconfigure([
          keymap.of([
            {
              key: "Mod-z",
              run: () => {
                session!.undoManager.undo();
                return true;
              }
            },
            {
              key: "Mod-y",
              mac: "Mod-Shift-z",
              run: () => {
                session!.undoManager.redo();
                return true;
              }
            }
          ]),
          ...readOnly
        ])
      });
      showCollabCursorsOn(lastActivePane.current);
      setStatus("Live");
    };

    void attachCollab().catch(e=>{if(!cancelled)console.error("Collaboration unavailable",e)});

    return () => {
      cancelled = true;
      setEditorBridge(null);
      setLineMenu(null);
      setCollabPeers([]);
      setCollabLocal(null);
      controller.abort();
      unsubscribeAwareness?.();
      collabSession.current?.destroy();
      collabSession.current = null;
      session?.destroy();
      detachComments?.();
      sourceEditor?.destroy();
      richEditor?.destroy();
      sourceView.current = null;
      richView.current = null;
      imagePickerView.current = null;
    };
  }, [
    activeEditor,
    activePane,
    comments,
    isEditorMounted,
    openInternal,
    noteId,
    persisted,
    schedule,
    trackImageUpload,
    uploadImage,
    uploadOrigin
  ]);

  React.useEffect(() => {
    sourceView.current?.dispatch({
      effects: settingsCompartment.reconfigure(currentEditorExtensions())
    });
    richView.current?.dispatch({
      effects: richSettingsCompartment.reconfigure(currentRichSettings())
    });
  }, [editorOptions, appEditorTheme]);

  React.useEffect(() => {
    sourceView.current?.dispatch({
      effects: sourceKeymapCompartment.reconfigure(
        sourceEditorKeymap(editorKeymap)
      )
    });
  }, [editorKeymap]);

  React.useEffect(() => {
    for (const view of [sourceView.current, richView.current]) {
      view?.dispatch({ effects: mentionCompartment.reconfigure(currentMentions()) });
    }
    richView.current?.dispatch({
      effects: richLanguageCompartment.reconfigure(currentRichLanguage())
    });
  }, [assetQuery, uploadOrigin, todos, people, editorSmartTables]);

  React.useEffect(() => {
    sourceView.current?.requestMeasure();
    richView.current?.requestMeasure();
  }, [editorFontSize, matchedTextSize]);

  const onTitle = (value: string) => {
    manualTitleRef.current = value;
    setManualTitle(value);
    schedule();
  };

  const addTag = (tag?: string) => {
    const next = tag ?? normalizeNoteTag(tagDraft);
    if (
      !next ||
      tagsRef.current.includes(next) ||
      tagsRef.current.length >= maxNoteTags
    ) {
      setTagDraft("");
      return;
    }
    const list = [...tagsRef.current, next];
    tagsRef.current = list;
    setTags(list);
    setTagDraft("");
    schedule();
  };

  const removeTag = (tag: string) => {
    const list = tagsRef.current.filter((item) => item !== tag);
    tagsRef.current = list;
    setTags(list);
    schedule();
  };

  openImageDialogRef.current = (view) => {
    imagePickerView.current = view ?? activeEditor();
    setImageDialogOpen(true);
  };

  const insertImages = (files: File[]) => {
    const view = imagePickerView.current ?? activeEditor();
    imagePickerView.current = null;
    if (!files.length || !view) return;
    trackImageUpload(
      (async () => {
        const urls: string[] = [];
        for (const file of files) {
          if (!isEditorMounted(view)) return;
          try {
            const url = await uploadImage(file);
            urls.push(uploadOrigin ? new URL(url, uploadOrigin).href : url);
          } catch (error) {
            if (isEditorMounted(view)) {
              toast(
                error instanceof Error
                  ? error.message
                  : "The image was not uploaded."
              );
            }
          }
        }
        if (!isEditorMounted(view) || !urls.length) return;
        view.dispatch(
          view.state.replaceSelection(
            urls.map((url) => `![image](${url})`).join("\n")
          )
        );
        if (
          activeEditor() === view &&
          isEditingView(modeRef.current) &&
          !document.activeElement?.closest('[data-slot="dialog-content"]')
        ) {
          view.focus();
        }
      })()
    );
  };

  const closeImageDialog = () => {
    setImageDialogOpen(false);
    const view = imagePickerView.current;
    imagePickerView.current = null;
    if (
      view &&
      isEditorMounted(view) &&
      isEditingView(modeRef.current) &&
      !document.activeElement?.closest('[data-slot="dialog-content"]')
    ) {
      view.focus();
    }
  };

  const split = mode === "split";
  const showEditor = split || mode === "editor";
  const showRichEditor = split || mode === "preview";
  // Match CodeMirror's line endings so Book mode can toggle tasks in imported notes.
  const bookContent = content.replace(/\r\n?/g, "\n");
  const editorStyle = editorSourceStyle(
    editorTheme,
    editorFontSize,
    accountPreferences ? undefined : sharedEditorPreferences?.textSize
  ) as React.CSSProperties;

  const toggleTask = (
    { from, to }: { from: number; to: number },
    checked: boolean
  ) => {
    const view = sourceView.current;
    // A render can lag behind a more recent edit. Don't apply old offsets.
    if (!view || contentRef.current !== content) return;
    view.dispatch({
      changes: { from, to, insert: checked ? "x" : " " },
      annotations: isolateHistory.of("full")
    });
  };

  React.useEffect(() => {
    const previous = previousMode.current;
    previousMode.current = mode;
    const source = sourceView.current;
    const rich = richView.current;
    if (!source || !rich) return;
    source.requestMeasure();
    rich.requestMeasure();
    const pane =
      previous === "preview"
        ? "rich"
        : previous === "editor"
          ? "source"
          : lastActivePane.current;
    const nextPane =
      mode === "preview" ? "rich" : mode === "editor" ? "source" : pane;
    if ((mode === "split" && previous !== "split") || nextPane !== pane) {
      const from = pane === "source" ? source : rich;
      const to = from === source ? rich : source;
      to.dispatch({
        selection: from.state.selection,
        scrollIntoView: mode !== "split",
        annotations: Transaction.addToHistory.of(false)
      });
      if (mode !== "split" && from.hasFocus) to.focus();
    }
    if (mode !== "split") return;

    const sync = connectSplitScroll(source, rich, pane);
    splitScroll.current = sync;
    return () => {
      splitScroll.current = null;
      sync.disconnect();
    };
  }, [mode, noteId]);

  const saveError = status === "Out of date" || status === "Not saved";
  const inWorkspaceHeader = Boolean(workspace);

  const saveCustomCss = React.useCallback(
    async (next: string) => {
      const css = scrubCustomCss(next);
      if (!persisted) {
        setCustomCss(css);
        return;
      }
      await enqueueSave(async () => {
        let revision: number;
        try {
          revision = await saveEdits();
        } catch (error) {
          reportEditSaveError(error);
          throw new Error("Save the note before updating custom CSS.", {
            cause: error
          });
        }
        const response = await fetch(`/api/notes/${noteId}`, {
          method: "PATCH",
          headers: noteHeaders(shareContextRef.current),
          body: JSON.stringify({ revision, customCss: css })
        });
        const data = await readSaveResponse(response);
        acceptSave(data);
        setCustomCss(
          typeof data.customCss === "string"
            ? scrubCustomCss(data.customCss)
            : css
        );
      });
    },
    [acceptSave, enqueueSave, noteId, persisted, reportEditSaveError, saveEdits]
  );

  return (
    <div
      data-slot={
        inWorkspaceHeader ? "workspace-note-editor" : "shared-note-editor"
      }
      className={cn(
        "@container flex h-full min-h-0 flex-col",
        inWorkspaceHeader ? "bg-sidebar" : "bg-workspace-paper"
      )}
    >
      {internalDialog}
      {mentions.menu}
      <NoteSurfaceStyles css={customCss} />
      <header
        data-slot="note-editor-header"
        className={
          inWorkspaceHeader
            ? "workspace-note-header-frame"
            : "grid shrink-0 gap-1.5 px-4 pt-3 pb-2 @md:px-7 @md:pt-5 @md:pb-3"
        }
      >
        <div
          className={
            inWorkspaceHeader
              ? "workspace-note-header grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 gap-y-1 px-1.5 py-0 md:gap-x-2 md:px-2 md:py-1.5 md:min-h-11"
              : "flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-1.5"
          }
        >
          {workspace ? (
            <div className="min-w-0">
              <FolderTrail
                workspace={workspace}
                folders={folders}
                folderId={folderId}
                quickNote={quickNote}
                variant="editor"
                sharedAccessKey={sharedAccessKey}
                title={
                  !persisted &&
                  manualTitle === undefined &&
                  title === untitledNoteTitle
                    ? ""
                    : title
                }
                onTitleChange={onTitle}
              />
            </div>
          ) : (
            <h1
              aria-label={title || "Untitled"}
              className="min-w-0 flex-[1_1_16rem]"
            >
              <input
                value={
                  !persisted &&
                  manualTitle === undefined &&
                  title === untitledNoteTitle
                    ? ""
                    : title
                }
                onChange={(event) => onTitle(event.target.value)}
                className="workspace-title h-11 w-full min-w-0 rounded-lg bg-transparent outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 @xl:h-14"
                placeholder="Untitled"
                aria-label="Title"
              />
            </h1>
          )}
          <div
            className={cn(
              "flex min-w-0 flex-nowrap items-center gap-1.5",
              inWorkspaceHeader ? "justify-end" : "@md:pb-1"
            )}
          >
            <span
              role="status"
              className={cn(
                "sr-only",
                (status === "Saving" || status === "Syncing") &&
                  (inWorkspaceHeader
                    ? "text-xs text-muted-foreground @5xl:not-sr-only"
                    : "text-xs text-muted-foreground @xl:not-sr-only @xl:mr-2")
              )}
            >
              {saveError || status === "Live" ? "" : status}
            </span>
            <CollabPresence
              local={collabLocal}
              peers={collabPeers}
              className="min-w-0 shrink"
            />
            <ToggleGroup
              aria-label="View mode"
              size="sm"
              spacing={0.5}
              className={cn(
                "shrink-0 p-0.5",
                inWorkspaceHeader ? "bg-sidebar-accent" : "bg-workspace-tile"
              )}
              value={[mode]}
              onValueChange={([next]) =>
                void primaryViews.find((item) => item.mode === next)?.action()
              }
            >
              {primaryViews.map((item) => (
                <ToggleGroupItem
                  key={item.mode}
                  value={item.mode}
                  aria-label={editorViewLabels[item.mode]}
                  title={editorViewLabels[item.mode]}
                  className={cn(
                    "w-7 px-0 text-muted-foreground data-pressed:text-foreground data-pressed:shadow-sm",
                    inWorkspaceHeader
                      ? "data-pressed:bg-sidebar-border"
                      : "data-pressed:bg-card"
                  )}
                >
                  <HugeiconsIcon
                    icon={item.icon}
                    className="size-4"
                    aria-hidden="true"
                  />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <NoteTags
              tags={tags}
              availableTags={availableTags}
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
                className={cn(
                  "shrink-0 rounded-full",
                  inWorkspaceHeader ? "px-2 @3xl:px-2.5" : "px-2.5"
                )}
                onClick={() => void actions.share.open()}
              >
                <HugeiconsIcon icon={Share01Icon} />
                <span
                  className={
                    inWorkspaceHeader
                      ? "hidden @3xl:inline"
                      : "hidden @sm:inline"
                  }
                >
                  Share
                </span>
              </Button>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className={cn(
                      "shrink-0 rounded-full text-muted-foreground",
                      inWorkspaceHeader
                        ? "bg-sidebar-accent"
                        : "bg-workspace-tile"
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
                  value={plugin?.m.id ?? mode}
                  onValueChange={(next) =>
                    views.some((p) => p.m.id === next)
                      ? switchPlugin(next)
                      : void overflowViews.find((item) => item.mode === next)?.action()
                  }
                >
                  {overflowViews.map((item) => (
                    <DropdownMenuRadioItem
                      key={item.mode}
                      value={item.mode}
                      closeOnClick
                    >
                      {editorViewLabels[item.mode]}
                    </DropdownMenuRadioItem>
                  ))}
                  {views.map(({m}) => (
                    <DropdownMenuRadioItem key={m.id} value={m.id} closeOnClick>
                      {viewTitle(m)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                {persisted && workspace ? (
                  <>
                    <DropdownMenuSeparator />
                    <ActionMenuItems actions={notePins(noteId, folderId)} />
                  </>
                ) : null}
                {persisted ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setHistoryOpen(true)}>
                      <HugeiconsIcon icon={HistoryIcon} />
                      Version history
                    </DropdownMenuItem>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setCustomCssOpen(true)}>
                  <HugeiconsIcon icon={PaintBrush01Icon} />
                  Custom CSS
                </DropdownMenuItem>
                {github && workspace && persisted ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        openGitSyncUi({
                          type: initialGitSync ? "note-settings" : "note-sync",
                          noteId
                        })
                      }
                    >
                      <HugeiconsIcon
                        icon={initialGitSync ? Settings01Icon : FolderSyncIcon}
                      />
                      {initialGitSync ? "Git sync settings" : "Sync with Git"}
                    </DropdownMenuItem>
                    {initialGitSync && !initialGitSync.autoSync ? (
                      <>
                        <DropdownMenuItem
                          onClick={() =>
                            openGitSyncUi({ type: "note-pull", noteId })
                          }
                        >
                          <HugeiconsIcon icon={GitPullRequestIcon} />
                          Pull from GitHub
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            openGitSyncUi({ type: "note-push", noteId })
                          }
                        >
                          <HugeiconsIcon icon={FolderSyncIcon} />
                          Push to GitHub
                        </DropdownMenuItem>
                      </>
                    ) : null}
                    {initialGitSync?.conflict ? (
                      <DropdownMenuItem
                        onClick={() =>
                          openGitSyncUi({ type: "note-conflict", noteId })
                        }
                      >
                        <HugeiconsIcon icon={Settings01Icon} />
                        Resolve Git conflict
                      </DropdownMenuItem>
                    ) : null}
                  </>
                ) : null}
                {canManage ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => void actions.file.move()}>
                      <HugeiconsIcon icon={FolderMoveToIcon} />
                      Move…
                    </DropdownMenuItem>
                    {sharePath ? (
                      <DropdownMenuItem
                        onClick={() => void actions.share.copyLink()}
                      >
                        <HugeiconsIcon icon={Copy01Icon} />
                        Copy share link
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem
                      onClick={() => void actions.publish.open()}
                    >
                      {settings.published ? "Publication settings" : "Publish"}
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            <CommentsToggle />
          </div>
        </div>
      </header>
      <div
        className={
          inWorkspaceHeader
            ? "relative min-h-0 flex-1"
            : "contents"
        }
      >
        <div
          className={
            inWorkspaceHeader
              ? cn(
                  "flex min-h-0 flex-col overflow-hidden rounded-xl bg-workspace-paper md:rounded-2xl",
                  isEditingView(mode)
                    ? "absolute inset-0 rounded-ee-none"
                    : "h-full"
                )
              : "contents"
          }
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
          {editorShowToolbar && isEditingView(mode) ? (
            <NoteFormatToolbar
              className={inWorkspaceHeader ? "pt-2" : undefined}
              restoreFocus={() => activeEditor()?.contentDOM}
            />
          ) : null}
          <div className="relative flex min-h-0 flex-1 flex-col">
            <NotePanes
              split={split}
              showEditor={showEditor}
              showRichEditor={showRichEditor}
              editor={
                <div
                  ref={sourceHost}
                  className="editor-source size-full"
                  style={editorStyle}
                  onFocusCapture={() => {
                    showCollabCursorsOn("source");
                  }}
                />
              }
              richEditor={
                <div
                  ref={richHost}
                  className={`editor-source editor-rich ${NOTE_MD_SURFACE} size-full`}
                  style={editorStyle}
                  onFocusCapture={() => {
                    showCollabCursorsOn("rich");
                  }}
                />
              }
            >
              {plugin && (
                <section aria-label={viewTitle(plugin.m)} className="min-h-0 min-w-0 overflow-hidden bg-workspace-paper">
                  <PluginView p={plugin} workspace={plugins.workspace} noteId={noteId} />
                </section>
              )}
              {mode === "slide" ? (
                <div className="col-span-full mx-3 mb-3 min-h-0 overflow-hidden rounded-2xl @md:mx-6 @md:mb-5">
                  <SlideView
                    content={content}
                    assetQuery={assetQuery}
                    uploadOrigin={uploadOrigin}
                  />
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
                        internalSource={noteId} shareContext={shareContext}
                        content={bookContent}
                        assetQuery={assetQuery}
                        uploadOrigin={uploadOrigin}
                        people={people}
                        onTodoChange={(from, to, insert) => {
                          const view = sourceView.current;
                          if (!view || view.state.readOnly || contentRef.current !== content) return;
                          view.dispatch({ changes: { from, to, insert }, annotations: isolateHistory.of("full") });
                        }}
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
            {!inWorkspaceHeader && isEditingView(mode) ? (
              <EditorStatusBar
                className="editor-status-standalone"
                status={cursorStatus}
                preferences={{
                  editorLineWrap,
                  editorShowToolbar,
                  editorSmartPaste,
                  editorSmartTables,
                  editorRelativeLineNumbers,
                  editorKeymap
                }}
                canPersist={Boolean(appearance)}
                onChange={patchEditorPreferences}
              />
            ) : null}
          </div>
        </div>
        {inWorkspaceHeader && isEditingView(mode) ? (
          <EditorStatusBar
            status={cursorStatus}
            preferences={{
              editorLineWrap,
              editorShowToolbar,
              editorSmartPaste,
              editorSmartTables,
              editorRelativeLineNumbers,
              editorKeymap
            }}
            canPersist={Boolean(appearance)}
            onChange={patchEditorPreferences}
          />
        ) : null}
      </div>
      <NoteImageDialog
        open={imageDialogOpen}
        imageUploadLimitMb={imageUploadLimitMb}
        onClose={closeImageDialog}
        onFiles={insertImages}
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
          pathForSlug={(publicationSlug) =>
            canonicalNotePublicPath(folders, {
              id: noteId,
              folderId,
              publicationSlug,
              published: true
            })
          }
        />
      ) : null}
      <LineNumberMenu
        menu={lineMenu}
        onClose={() => setLineMenu(null)}
        onShowHistory={
          persisted
            ? (menu) => {
                setLineMenu(null);
                setLineHistory(menu);
              }
            : undefined
        }
      />
      {lineHistory ? (
        <LineEditHistory
          noteId={noteId}
          line={lineHistory.line}
          anchor={lineHistory.anchor}
          onClose={() => setLineHistory(null)}
          onOpenFullHistory={() => {
            setLineHistory(null);
            setHistoryOpen(true);
          }}
        />
      ) : null}
      {persisted ? (
        <NoteVersionHistory
          noteId={noteId}
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          onRestored={(payload) => {
            revisionRef.current = payload.revision;
            contentRef.current = payload.content;
            setContent(payload.content);
            lastSaved.current = {
              ...lastSaved.current,
              content: payload.content
            };
            if (payload.autoTitle) setManualTitle(undefined);
            else {
              manualTitleRef.current = payload.title;
              setManualTitle(payload.title);
            }
            const view = sourceView.current;
            if (view && view.state.doc.toString() !== payload.content) {
              view.dispatch({
                changes: {
                  from: 0,
                  to: view.state.doc.length,
                  insert: payload.content
                },
                annotations: Transaction.addToHistory.of(false)
              });
            }
            setStatus("Live");
          }}
        />
      ) : null}
      <NoteCustomCssDialog
        open={customCssOpen}
        initialCss={customCss}
        onClose={() => setCustomCssOpen(false)}
        onSave={saveCustomCss}
      />
    </div>
  );
};
