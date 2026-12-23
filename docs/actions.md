# Action library

Backtick has one registry of commands. The command palette, the editor toolbar, menus, and the keyboard listener all call those same functions. An action does not own note text. `run` receives the current `ActionContext` and calls a server action, the editor bridge, or a UI helper.

## Shape

```ts
type ShortcutBinding = {
  key?: string
  primary?: boolean // Cmd on Apple, Ctrl elsewhere
  shift?: boolean
  alt?: boolean
  code?: string
}

type ActionSpec = {
  id: string
  name: string
  description?: string // palette search text
  shortcut?: readonly ShortcutBinding[]
  category: "File" | "Edit" | "View" | "Share" | "Workspace" | "Account" | "Help"
  palette?: boolean // default true
  shortcutActive?: boolean // default true when shortcut is non-empty
  enabled?: (ctx: ActionContext) => boolean
  run: (ctx: ActionContext, ...args: unknown[]) => unknown
}
```

`defineAction` in `lib/actions/registry.ts` returns a callable proxy. Calling it runs the command. `.id`, `.name`, `.enabled()`, and the rest read the metadata. Importing `lib/actions/definitions.ts` registers every command. `lib/actions/index.ts` groups the same functions as `actions.file`, `actions.edit`, `actions.view`, `actions.share`, `actions.publish`, `actions.workspace`, `actions.account`, and `actions.help`.

`enabled()` checks the mounted host; `enabled(context)` checks the supplied context, which lets the palette render from the current React state. Both use `spec.enabled`, or true when no predicate is supplied. `shortcutActive` is false when `shortcutActive: false` or when there is no shortcut. Editor-owned commands set `shortcutActive: false`: the chord stays visible in the palette, and CodeMirror derives its keymap from the same action metadata. The window listener does not steal those keys from the editor.

There is no shortcut-override store. Chords are the ones on the action.

## Host

`components/action-host.tsx` binds one module-level context in a layout effect and owns the palette and shortcut dialog. It listens for `keydown` on `window` in the capture phase. The signed-in shell mounts it with workspace data. A shared note that can be edited mounts `components/standalone-host.tsx` instead, with no workspace or account commands.

```ts
type ActionContext = {
  workspaceSlug: string | null
  folderId: string | null
  folderName?: string // set on a live folder page
  noteId: string | null
  noteInTrash?: boolean
  canManageNote?: boolean
  role: "admin" | "member" | null
  ui: {
    commandPaletteOpen: boolean
    overlayOpen: boolean
    openCommandPalette: () => void
    closeCommandPalette: () => void
    openShortcuts: () => void
    openNewWorkspace: () => void
    prompt: (request: { title: string; placeholder?: string; initialValue?: string; selectInitialValue?: boolean }) => Promise<string | null>
    confirm: (request: { title: string; message: string; confirmLabel: string }) => Promise<boolean>
    toast: (message: string) => void
    navigate: (href: string) => void
    refresh: () => void
  }
}
```

`require` throws `"Action called before the action host is mounted."` when nothing has bound a context. Call sites use `actions.file.newNote()` and do not thread the context through.

The editor bridge in `lib/editor-bridge.ts` is separate. The mounted CodeMirror view registers formatting, focus, and image-picker operations keyed to its note. Note actions use the same note-scoped UI registration for saving and for sharing or publishing when the viewer can manage the note.

## Command palette

Open it from the Search button, `Cmd/Ctrl+P`, or `Cmd/Ctrl+Shift+P`. Search ranks exact and partial names ahead of fuzzy matches on names, descriptions, categories, and navigation metadata. From two characters, it also searches note contents in the active workspace. Use the arrow keys to select, Enter or the footer button to run, and Escape to dismiss.

The palette includes actions whose `palette` is not false and whose `enabled(context)` passes. Search can also open notes and folders in the active workspace and switch to other workspaces. Body matches show a highlighted excerpt. Navigation entries call `actions.workspace.openItem(href)` instead of navigating independently. Deleted items are not indexed. Recent entries are stored by ID in local storage per user, and only entries still available in the current context are shown. Shared-note launchers do not store history.

## Keyboard listener

```
matches = matchingShortcutActions(event)

if matches contains view.commandPalette and no other dialog is open:
  preventDefault, stopPropagation, call it, return

if target is input, textarea, select, contentEditable, or inside .cm-editor:
  return

if the palette, shortcuts, workspace dialog, prompt, or confirm is open:
  return

action = first match whose enabled() is true
if none:
  if matches is non-empty: preventDefault, stopPropagation
  return
preventDefault, stopPropagation, call action()
```

The palette chords work inside the editor. Every other chord is left to CodeMirror or the field. A matched but disabled action still swallows the event when focus is not in a field. Repeated keydown events do not run actions repeatedly.

Apple labels join Option, Shift, and Command with the key (`⌥⌘K`). Other platforms use `Ctrl+Alt+Shift+K`. `primary` matches Meta or Ctrl on Apple, and Ctrl elsewhere.

## Commands

| Chord | Id | Name | Notes |
| --- | --- | --- | --- |
| ⌥⌘N | `file.newNote` | New note | Creates a note in the open folder and opens it. |
| | `file.newQuickNote` | New quick note | Opens an unsaved draft. It appears in Quick notes after you enter a title or Markdown. |
| ⌥⇧⌘N | `file.newFolder` | New folder | Prompts for a name. |
| | `file.renameFolder` | Rename folder | Uses the open folder, or pass its id and current name. |
| | `file.deleteFolder` | Move folder to trash | Uses the open folder, or pass its id. Confirms before moving descendants to Trash. |
| | `file.restoreFolder` | Restore folder | Palette hidden. |
| | `file.duplicate` | Duplicate note | Uses the open note, or pass its id. |
| | `file.delete` | Move note to trash | Current note, or pass a note id. |
| | `file.restore` | Restore note | Palette hidden. |
| | `file.bookmark` | Toggle bookmark | |
| ⌘S | `file.save` | Save note | CodeMirror keymap. Listener ignores it. |
| ⌘Z | `edit.undo` | Undo | CodeMirror keymap. Listener ignores it. |
| ⇧⌘Z | `edit.redo` | Redo | CodeMirror keymap. |
| ⌘B | `edit.bold` | Bold | Wraps the selection in `**`. |
| ⌘I | `edit.italic` | Italic | |
| ⇧⌘X | `edit.strike` | Strikethrough | |
| | `edit.heading` | Heading | Toggles `## ` on the selected lines. |
| ⌘E | `edit.code` | Inline code | |
| | `edit.codeBlock` | Code block | |
| | `edit.bulletList` | Bulleted list | |
| | `edit.orderedList` | Numbered list | |
| | `edit.alphabeticalList` | Alphabetical list | Prefixes lines with `a. `. |
| | `edit.taskList` | Task list | |
| ⇧⌘K | `edit.link` | Link | CodeMirror keymap. |
| | `edit.image` | Image | Opens the hidden file input. |
| | `edit.table` | Table | |
| | `edit.separator` | Separator | Inserts `---`. |
| | `edit.comment` | Comment | Inserts an HTML comment. This is not a discussion comment. |
| ⌥⌘1 | `view.split` | Split view | Enabled on a note. |
| ⌥⌘2 | `view.editor` | Editor only | |
| ⌥⌘3 | `view.preview` | Preview only | |
| ⌥⌘4 | `view.book` | Book mode | |
| ⌥⌘5 | `view.slide` | Slide mode | |
| ⌘P, ⇧⌘P | `view.commandPalette` | Command palette | Also works inside the editor. |
| ⌘/ | `help.shortcuts` | Keyboard shortcuts | |
| | `share.open` | Share | |
| | `share.copyLink` | Copy share link | Uses the saved link on the open note, or pass a slug. |
| | `publish.open` | Publish | |
| | `workspace.create` | New workspace | |
| | `workspace.members` | Workspace members | |
| | `workspace.settings` | Workspace settings | |
| | `workspace.openItem` | Open workspace item | Parameterized action used by workspace search results. |
| | `workspace.quick-notes`, `workspace.bookmarks`, `workspace.activity`, `workspace.trash` | Open library view | Uses the current workspace. |
| | `account.settings` | Account settings | |
| | `account.notifications` | Open notifications | |
| | `account.admin` | Admin | Enabled for app admins. |
| | `account.signOut` | Sign out | |

View mode is a module-level value in `lib/view-mode.ts`. The note screen subscribes to it. Desktop starts on split. A viewport under 800px switches that first visit to the editor.

## Adding a command

1. Call `defineAction` in `lib/actions/definitions.ts`.
2. Use a stable dotted id and a category.
3. Put the labeled chord first. Set `shortcutActive: false` when CodeMirror or another control must own the key.
4. Gate context with `enabled`, including "is a note open?".
5. The no-arg path is the palette and shortcut path. Optional ids come after that for row menus.
6. Export it from `lib/actions/index.ts` on the `actions` object.
7. Point buttons and menus at `actions.some.command`. Do not add a second listener for the same chord.
