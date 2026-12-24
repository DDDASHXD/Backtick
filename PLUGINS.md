# Backtick extensions · API 3

Use [Backtick 0.0.3 or newer](https://github.com/DDDASHXD/Backtick) with [SDK 1.2](https://www.npmjs.com/package/@backticknotes/plugin-sdk). Existing API 3 archives still work. API 1 and 2 archives need a port. Remove old packages before upgrading and back up your database, upload and plugin volumes, credentials and session secret.

**Install at your own risk.** Every extension can execute code in the browser and server process, read secrets, alter other workspaces and destroy data. Activation scopes control behavior. They offer no security isolation. Review code and the actual release archive on every update.

## Install and activate

1. An instance administrator opens Admin settings → Plugin store. Choose a ZIP, GitHub repository or HTTPS release. To use the [catalog](https://github.com/DDDASHXD/backtick-plugin-registry), connect it in store settings. The catalog pins a manifest and SHA-256 per release. Anyone controlling the catalog can change those pins.
2. Check the source, version and digest. Acknowledge unrestricted access, install and enable. The server entry runs with the host's privileges when enabled, even before anyone opens a view.
3. In Settings → Plugins, users activate personal features and owners activate workspace features. Instance features follow the administrator's enable switch. Choose replacements explicitly. Personal choices take precedence over workspace choices, then instance choices. A disabled implementation falls back to the next available choice or the built-in feature.
4. Restart for authentication, collaboration or packages that declare `restart`. Check pending changes before restarting. Back up Markdown and let writes finish first. Custom providers must persist Markdown before shutdown. Switching resets provider state such as Yjs history.

Use `PLUGIN_OFFLINE=true` to disconnect catalog access. This cannot restrict an extension's own network code. Keep `PLUGIN_DIR` durable and shared by the web and collaboration processes.

## Author an extension

Run `npm install -D @backticknotes/plugin-sdk@^1.2.0 typescript @types/react @types/react-dom` and `npm install react react-dom`. Copy the SDK example into an empty project or start with the [template](https://github.com/DDDASHXD/backtick-plugin-template). Run `npx backtick-plugin` to produce `plugin.zip`. ZIP and expanded contents each have a 32 MiB limit. Upload the ZIP to a GitHub release tagged `v<version>`. Never republish different bytes at the same version.

A manifest uses `apiVersion: 3`, a namespaced ID, name, three-part version, description, author and license. Set `scopes` to an array of personal, workspace or instance. Use the SDK manifest export for the full schema. The packer bundles TypeScript and TSX entry points. Never include secrets in client bundles.

### Choose your entry points

The [template and author guide](https://github.com/DDDASHXD/backtick-plugin-template/tree/main/docs) cover lifecycle, source files, typed APIs, deployment and recovery. You can omit views altogether. The convenience methods on `app` are one way to use the host.

- **Client** · Set `client: true` to run `src/client.tsx` while active. Use the host React instance, DOM, browser APIs, global CSS imports, `api.router`, `api.actions`, `api.editor` and `api.mutations`. These modules expose Backtick’s actual registry, editor bridge and server actions. `api.context().shellData` includes the user, workspace summaries and trees. Use `api.intercept<ShellData>("shell.data", transform)` to return a new snapshot. Transform React children through `slot.shell`, `slot.page`, `slot.sidebar`, `slot.editor` or `slot.mobile-navigation`. Keep render transforms synchronous and pure. Call `api.invalidate()` after external state changes.
- **Server** · Set `server: true` to load `src/server.ts` in Node. Handlers receive `(request, user, core)`. Use `core.store`, `core.queries`, `core.permissions`, `core.session`, `core.auth`, `core.database` and `core.ObjectId` for direct access to Backtick modules in request context. Check the [host source](https://github.com/DDDASHXD/Backtick/tree/main/lib) when upgrading. Module signatures follow the host. Native code also has Node built-ins, network access and the database.
- **Transport** · `api.fetch(init, query)` in clients and `app.fetch(init, query)` in views or settings return a raw Response from the authenticated extension route. Supply standard RequestInit and an optional query string or URLSearchParams. Check response status. Streams and binary bodies bypass the JSON plugin bridge. Infrastructure limits still apply.
- **Public routing** · Include instance scope, `server: true` and `"mounts": ["/example"]`. Call `api.publicRoute((request, _user, core) => new Response("Hello"))`. Anyone can call this handler. The user argument is null. Check identity and authorization explicitly before using private data. Mounts take over a path and its descendants before sign-in. Longest segment match wins, then lowest extension ID. A root mount can replace almost the entire site. Setup, health, extension APIs, recovery and framework assets stay reserved. Safe mode bypasses mounts.

### Document providers and composition

Declare `"documents": [{"id":"entry","label":"Entry"}]` with client, server and instance scope. The stable type key is the package ID followed by a colon and the local ID. Existing records default to Markdown. The host adds New and palette commands. Typed records use existing workspace membership, folders, tags, permissions, revisions, trash and sharing. See the [complete provider guide](https://github.com/DDDASHXD/backtick-plugin-template/blob/main/docs/documents.md).

- Register `api.document("entry", {create, patch, search, serialize, deserialize, resolve, summary, renderPublic, export})` on the server. These callbacks are optional. The host stores a JSON payload, a text projection for Git and a search projection. Render public output explicitly. When the provider is disabled, existing data stays available for export and payload edits fail.
- Register `api.document("entry", {editor, row})` on the client. The editor receives note, writable and manageable. Use `api.documents.read(id)`, `api.documents.patch(id, {revision, documentData})` and `api.documents.create(type, data)`. Subscribe to the host Y.Doc and awareness with `api.room(id, listener)`. Keep extension maps namespaced and check canWrite. Shared maps and the durable document payload are separate. Commit a payload snapshot for search, publishing and Git.
- Use `api.onDocument(stage, handler)` for sequential server transforms across types, including Markdown. Stages are resolve, patch, search and public. The second argument contains id, workspaceId, actor and type. Server writes through the patch API and live collaboration have separate lifecycles.
- Use `api.wrap(slot, component, predicate)` for composable React boundaries. Render children to keep inner layers. New boundaries include note-card, note-row, sidebar-section and sidebar-rail. Add menu actions with `api.newItem`, DOM drops with `api.dropTarget` and in-shell routes with `api.route("studio", View)`. Use host dialogs, menus, cards and buttons via `api.ui`. Public mounts can exempt path prefixes through `passThrough`.

### Host UI in native clients

With SDK 1.3 and Backtick 0.0.6 or newer, import components in `src/client.tsx` or read them from `api.ui`. Backtick supplies the live components and theme. Updating the app updates their appearance after reload, provided the props remain compatible.

```tsx
import { Button, Input, toast } from "@backticknotes/plugin-sdk/host-ui"

export function TitleField() {
  return (
    <form onSubmit={event => {
      event.preventDefault()
      toast(String(new FormData(event.currentTarget).get("title")))
    }}>
      <Input name="title" aria-label="Title" required />
      <Button type="submit" variant="outline">Preview</Button>
    </form>
  )
}
```

The module includes form controls, dialogs, sheets, navigation, menus, cards, tooltips and toast notifications. The app mounts the toaster. Supply CSS for any custom styles. The SDK packer leaves these imports for the native client loader. For standalone views and settings in a shadow root, use `@backticknotes/plugin-sdk/ui` and `@backticknotes/plugin-sdk/ui.css`. Older app releases through 0.0.4 cannot resolve the new module.

### Backtick UI playground

Open **Settings → Developer → Browse components** or visit `/ui` while signed in. Search the runtime exports and select a name to copy its import. The examples use local state. The workspace example supports tag filtering, grouping, layout changes, context menus and editing tags. The document example includes an editable title, formatting, split panes and sharing.

The expanded components require a host and SDK that include this catalog. Use `@backticknotes/plugin-sdk/host-ui` in a native client, or access the same controls through `api.ui`. For an opt-in standalone view, use `src/main.host.tsx`. For a custom settings entry, use `src/settings.host.tsx`. Keep the usual manifest declarations. The packer prefers these files over the corresponding standalone entries. Default-export a React component. Backtick renders it in the app tree and supplies React, styles, portals and theme variables. Use the SDK's `app` methods for data. Backtick handles mounting and unmounting. Existing `main.tsx` and `settings.tsx` entries keep their shadow roots.

```tsx
// src/settings.host.tsx
import { useState } from "react"
import {
  SettingsGroup, SettingsRow, SettingsSwitch, SearchField, TagList,
} from "@backticknotes/plugin-sdk/host-ui"

export default function Preferences() {
  const [query, search] = useState("")
  const [show, toggle] = useState(true)
  const tags = ["ideas", "reading", "research"].filter(tag => tag.includes(query))
  return (
    <SettingsGroup title="Topics">
      <SettingsSwitch title="Show tags" checked={show} onCheckedChange={toggle} />
      {show && (
        <SettingsRow title="Filter">
          <SearchField label="Search tags" value={query} onChange={search} />
          <TagList tags={tags} />
        </SettingsRow>
      )}
    </SettingsGroup>
  )
}
```

| Surface | Components to start with |
| --- | --- |
| Workspace | `WorkspacePage`, `WorkspaceHeader`, `WorkspaceToolbar`, `FolderTrail`, `SectionHeading`, `FolderCard`, `DocumentCard`, `EmptyState` |
| Navigation | `Sidebar`, `SidebarItem`, `SettingsShell`, `Breadcrumb`, `Tabs`, `Command` |
| Open document | `DocumentFrame`, `DocumentTopBar`, `EditableNoteTitle`, `ViewSwitcher`, `DocumentBody`, `Toolbar`, `ToolbarGroup`, `ToolbarButton`, `NotePanes`, `MarkdownView` |
| Tags | `NoteTags`, `TagEditor`, `TagList`, `WorkspaceTagFilter`, `WorkspaceViewOptions`, `tagsForNotes`, `filterWorkspaceNotes`, `groupWorkspaceNotes` |
| Actions | Pass the same `MenuAction[]` to `ActionContextMenu` and `CardMenu`. Use `ActionMenuItems` inside a custom dropdown. |
| Settings | `SettingsPage`, `SettingsGroup`, `SettingsRow`, `SettingsSwitch`, `PreferenceOptions`, `PreferenceFooter` |
| Dialogs | `Modal`, `ShareDialog`, `SharePublishDialog`, `SharePanel`, `PersonPicker`, `AccessSelect`, `MoveNoteDialog`, `Sheet` |
| Dates and times | `DatePicker` (`mode` of `date`, `datetime`, or `time`), `DatePickerPanel`, `Calendar`, `TimePicker` |
| Identity and theme | `IdentityAvatar`, `PersonOption`, `CollabPresence`, `Icon`, `icons` and the CSS variables in `/ui?view=theme` |

For full-screen editors put the top bar and body inside `DocumentFrame`. The workspace variant activates the app shell's editor layout. Pass `workspace={false}` to all three on standalone shared pages. Use `leading` for the title or folder trail and top bar children for actions. Custom host views can use inline styles with theme variables or a scoped native client stylesheet. Backtick does not compile Tailwind utilities from plugin files.

For plugin records, connect `SharePanel`, `PersonPicker` and `TagEditor` to your own callbacks. For real Backtick records, `ItemSharing`, `NoteAuthorDialog`, `WorkspaceNoteTagEditor`, `NoteEditor`, `FolderBrowser` and `WorkspaceSidebar` use the running app and can trigger real changes. Use the correct workspace, IDs and permission flags. Mount these components only in appropriate app contexts. Avoid rendering an extension slot's own host component recursively inside it.


### Local rebuilds

On a disposable installation only, set `BACKTICK_EXTENSION_DIR` to a trusted directory visible inside the web process. Run `npx backtick-plugin --watch` in the extension project. The CLI atomically replaces plugin.zip. Backtick polls for changes and reloads the server and browser entries. The local package runs instance-wide without store approval. Use an ID absent from the store. Restart providers require a regular installation. Clear the variable and restart when finished. Safe mode bypasses the loader.

### Replace a component

Declare `"client": true` and `"replaces": ["mobile-navigation"]`. In `src/client.tsx` export a default function.

```tsx
import type { Client } from "@backticknotes/plugin-sdk"

export default function activate(api: Client) {
  api.register("mobile-navigation", ({ toggle }) =>
    <button onClick={toggle}>Open navigation</button>, true)
  api.command("Go home", () => location.assign("/"))
}
```

Use the third argument to replace. Omit it to append. The host supplies React, current workspace, slug, notes, noteId and original children. Built-in slots include shell, sidebar, editor and mobile-navigation. Use `api.context()` for fresh context, `api.getEditorBridge(id)` for the live editor and `api.intercept("navigate", handler)` to transform navigation from shell actions. Register cleanup through `api.onUnload`, return a disposer or use `api.signal`. See [Floating Navigation](https://github.com/DDDASHXD/backtick-plugin-floating-navigation).

### Add a view or server endpoint

Set `view` to a label and `presentation.scope` to workspace or note. Use `mount` from the SDK in `src/main.tsx`. Views render in a shadow root in the host document. The SDK supplies `app.notes()`, editor reads and edits, collections, settings, files and declared HTTP actions. Custom settings use `src/settings.tsx`. A scheduled job uses a function expression in `background.js` and runs in Node.

Set `server` to true and export a default function in `src/server.ts`. Use `api.db` for MongoDB, `api.route(handler)` for authenticated requests at `/api/extensions/<id>`, and `api.intercept` for workspace events such as note.updated. The handler receives a Request and the signed-in user. Validate membership before accessing workspace data. Call it with `app.server(payload)` or `api.server(payload)`. See [Command Center](https://github.com/DDDASHXD/backtick-plugin-command-center).

### Attach comments to a selection

On Backtick 0.0.7 or newer, SDK 1.4 exposes the workspace comment sidebar to native document components through `api.useComments?.()` and to standalone note views through `app.comments`. Both can be absent outside a note or on older hosts. Backtick handles access, persistence, replies, reactions and resolution.

```tsx
// In a native document component
const comments = api.useComments?.()
api.React.useEffect(() => comments?.onNavigate(({ key }) => {
  if (key) revealCell(key)
}), [comments, revealCell])

function onCellSelection(id: string, text: string, element: HTMLElement) {
  comments?.offer({ key: id, quote: text }, element.getBoundingClientRect())
}
```

Pass a stable key and the selected quote, or use a UTF-16 `from` offset and optional `before` and `after` context for Markdown. Use `compose(anchor)` to start a draft directly, `open(threadId)` to select an existing thread, and `subscribe((threads, activeId) => …)` to draw highlights. Both subscription methods return cleanup functions. The sidebar is private to workspace members who can read the note.

### Replace a shared service

Declare instance scope, server and restart, and name the service in replaces. Use `api.provide("authentication", ({token, cookies, resolveUser}) => resolveUser(token))` to customize request identity. Recovery uses built-in session validation. For collaboration, enable the client too. Register a server factory with `api.provide("collaboration", ({notes, createCollabServer}) => createCollabServer())`. Implement listen and destroy, including flushing writes on destroy. Use `api.role` to distinguish web and collaboration processes. Export a named `collaboration` binding from the client entry. It receives source and rich CodeMirror views, noteId, auth, signal and onUnload. Respect auth.canWrite, persist Markdown, stop old sessions on disconnect and release listeners on unload.

## Recovery

Open `/api/extension-recovery` with a built-in administrator session to disable or roll back an extension independently of the shell. Restart after recovery. If startup fails repeatedly, the host disables extensions. Set `BACKTICK_SAFE_MODE=true` and recreate the containers to bypass extension loading manually. Remove the failing package or roll it back before clearing safe mode. Rollback restores code only. Restore backups for data loss. Native code can defeat recovery, crash the process or block cleanup.

The SDK lives in `packages/plugin-sdk` and keeps the public name `@backticknotes/plugin-sdk`. Host UI types come from `@backtick/ui` plus the remaining web adapters. Run `pnpm test`, `pnpm typecheck` and `pnpm build` from the repository root. Use isolated disposable MongoDB databases for integration tests. The native integration suite drops its test database.
