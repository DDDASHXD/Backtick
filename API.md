# WhackMD

Self-hosted markdown workspaces. The app is a Next.js 16 App Router project with shadcn/ui, Tailwind CSS 4, MongoDB, and Hugeicons. Package manager is npm. React components in the app are arrow functions and use `React.useState` / `React.useEffect`. New files use dash-case names.

Live collaboration and export are not implemented. The note model and `lib/collab/provider.ts` are the seam for collaboration later.

## Run

Local, with MongoDB already reachable at `MONGODB_URI`:

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env` first. Without `SESSION_SECRET`, development falls back to `whackmd-dev-session-secret`. Production refuses to start signing sessions without `SESSION_SECRET`.

Docker development (source mounted, MongoDB on port 27017):

```bash
docker compose -f docker-compose.dev.yml up --build
```

Production image `whackmd` (no host port, for a reverse proxy such as Coolify):

```bash
docker compose up --build
```

`Dockerfile` builds a Next.js `output: "standalone"` server with `npm ci` and `npm run build`. The entrypoint creates `/data/uploads` and drops to the `nextjs` user. Dev compose uses `npm ci` and `npm run dev`.

## Environment

| Name | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | yes in Docker | Default locally is `mongodb://whackmd:whackmd@127.0.0.1:27017/whackmd?authSource=admin`. |
| `SESSION_SECRET` | yes in production | HMAC key for the session cookie. |
| `APP_URL` | recommended | Public origin used in invite links, for example `https://whackmd.skxv.dev`. |
| `UPLOAD_DIR` | no | Image files. Default `uploads`. Docker production uses `/data/uploads`. |
| `SMTP_HOST` | no | When set, invites are emailed. Otherwise the UI shows a copyable link. |
| `SMTP_PORT` | no | Default `587`. Port `465` or `SMTP_SECURE=true` uses TLS. |
| `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | no | SMTP auth and From address. |

There is no `ADMIN_PASSWORD`. The first boot creates the admin in the browser.

## Boot and accounts

Public registration is off by default. An admin can enable it in Admin → Settings. `proxy.ts` runs on the Node.js runtime.

- Zero users: every page redirects to `/setup`. That form creates the admin, a personal workspace, and a session.
- After that, `/setup` redirects to `/sign-in`.
- Missing session cookie on a private path redirects to `/sign-in?next=...`.
- `/admin` loads the session from MongoDB and redirects non-admins home.
- When registration is enabled, `/sign-in` links to `/register`. A successful registration creates a member account, starts a session, and opens the personal workspace or the requested local page.

The cookie is `whackmd_session`. Its value is `base64url(json).hmac`. The JSON is `{ sid, role, exp }`. `sid` is the session document id, not the user id. The cookie is httpOnly, SameSite lax, and a month long. Pages still load the session and user from MongoDB. A disabled user has no session and cannot sign in.

Passwords are `scrypt` strings: `scrypt$<salt>$<hash>`.

Each new user gets a personal workspace they cannot delete. They can create team workspaces. Workspace roles are `owner`, `admin`, and `member`. App roles are `admin` and `member`.

The New workspace dialog accepts an optional custom address (`/w/<slug>`) and pending member or admin invitations. Search for an existing account by name or email to send an in-app invite, or enter an email to invite by link. A blank address is generated from the name; an explicitly chosen address must be available. If SMTP isn't configured and an invite isn't sent in-app, copy its link from the Members page.

The app remembers the last workspace visited in a cookie scoped to the account in that browser or installed web app. `/` and sign-in without a specific destination reopen it if the account is still a member; otherwise they use the personal workspace.

Invites last 14 days.

- An admin can create a user directly, create an account invite, or send an eligible existing account an invitation to accept the instance admin role.
- A workspace owner or admin can select an existing account to send an in-app invitation. A known, administrator-created account can also be found by exact email. A typed email alone does not address a self-registered account; choose that account in search to reach its inbox.
- The recipient must accept an invitation before access is granted. Signing in does not accept invitations automatically. In-app invitations are tied to the recipient account ID, including when opened through a copied link.
- Email-only invites retain a shareable `/invite/[token]` link and are emailed when SMTP is configured. If an invited address doesn't have an account yet, its link can create one even when registration is closed. Existing email-link invitations remain usable.
- The notifications inbox keeps read state and invitation history. Marking a notification read does not accept or decline it. The shell checks unread counts while visible, on focus, and after inbox actions.

### Import from HackMD

Open **New workspace > Import from HackMD**, or **Workspace settings > Import from HackMD** in an existing workspace. Enter a [HackMD API token](https://hackmd.io/settings#api) and choose a personal or team workspace. Importing into an existing workspace requires the owner or admin role.

The importer copies nested and empty folders, note placement, raw Markdown, titles, and tags. Existing folders and notes are never matched by name or overwritten; importing the same source again skips items already copied. Imported notes are unpublished and private to the importer and workspace owners/admins unless member read access is explicitly enabled. Notes that HackMD no longer makes available are reported as skipped. HackMD-hosted images and note links remain in the Markdown as-is. Memberships, comments, and edit history are not copied.

Progress is saved in batches. If the import is paused or hits HackMD's rate limit, the person who started it can reopen the destination workspace settings and resume with a token from the same HackMD account. Tokens are never stored. Ending an import keeps anything already added.

## Collections

Database name comes from `MONGODB_URI` (`whackmd` in the compose files). Indexes are created on first connection in `lib/db.ts`.

`users`: `name`, `email` (unique), `emailUnverified` (true for self-registered accounts), `passwordHash`, `role`, `disabled`, `createdAt`.

`settings`: singleton with `_id: "instance"` and `registrationAllowed` (defaults to false when missing).

`sessions`: `userId`, `expiresAt`, `createdAt`.

`workspaces`: `name`, `slug` (unique), `ownerId`, `kind` (`personal` or `team`), `createdAt`.

`memberships`: `workspaceId`, `userId` (unique together), `role`, `createdAt`.

`hackmd-imports`: source and destination IDs, a folder and note inventory, progress counters, and a short processing lease. Pending jobs expire after 30 days of inactivity; imported content is retained.

`folders`: `workspaceId`, `parentId` (null at the workspace root), `name`, `slug` (unique among living siblings), `siteSlug` (unique when it is a string), `siteIndexNoteId`, `publishedAt`, `createdAt`, `updatedAt`, `deletedAt`. Nesting is unlimited.

`notes`: `workspaceId`, `folderId`, `quick` (optional; true for quick notes), `title`, `autoTitle` (optional; true while the title follows the opening heading), `content` (markdown string), `tags`, `createdBy`, `revision` (integer, starts at 1), `shareSlug` (unique when it is a string), `shareView` (`edit`, `view`, `book`, `slide`), `readPermission` and `writePermission` (`owner`, `workspace`, `link`), `commentsEnabled`, `publication` or null, timestamps, `deletedAt`.

Quick notes have no folder and appear in the workspace's Quick notes library instead of its root file list. Other library filters and note permissions still apply. Existing notes without a `quick` field remain regular notes.

`publication`: `status` (`draft` or `published`), `description`, `coverPath`, `topics`, `slug`, `publishedAt`.

`comments`: `noteId`, `userId`, `body`, `createdAt`.

`invites`: `email`, `kind` (`instance` or `workspace`), `workspaceId`, `role`, `token` (unique), `invitedBy`, `recipientId` (optional account ID for in-app invitations), `openKey` (unique while pending for new invitations), `expiresAt`, `acceptedAt`, `declinedAt`, `createdAt`. A temporary `claim` prevents simultaneous redemption and revocation.

`notifications`: `recipientId`, `title`, `body`, `createdAt`, nullable `readAt`, optional unique `dedupeKey`, and a typed `event` payload. Invitation events reference the invite by ID so the inbox can show its current state.

`bookmarks`: `userId`, `noteId` (unique together), `createdAt`.

`uploads`: `userId`, `noteId`, `contentType`, `createdAt`. The bytes live at `UPLOAD_DIR/<id>`. Knowing the id is enough to GET the file.

Trash is `deletedAt`. Deleting a folder stamps that folder, its descendants, and the notes inside them with one time. Restore brings back rows with that same stamp. A note whose folder is still in the trash cannot be restored on its own.

## Permissions

Read:

- `link`: anyone, including anonymous visitors of `/s/[slug]`.
- `workspace`: members, plus the creator and workspace owners/admins.
- `owner`: the creator and workspace owners/admins.

Write cannot be wider than read (`owner` < `workspace` < `link`). `link` write still requires a signed-in account. Anonymous visitors can read a link-shared note and see a sign-in link when the share view is Edit. Workspace owners and admins can read and write notes in the workspace, including notes marked only me, so a private note is not stranded.

Share and publish settings require the creator or a workspace owner/admin (`canManageNote`). App admins are not members of every workspace and do not bypass note permissions. They see counts and manage accounts.

A published note is world-readable at its `/p/...` URL even when the share permission is only me. `/s/[slug]` still follows the share permission.

Comments require `commentsEnabled` and a signed-in user who can see the note, or any signed-in user when the note is published.

## Routes

| Path | Who | What |
| --- | --- | --- |
| `/setup` | first boot | Create the admin. |
| `/sign-in` | public | Email and password. Optional `next` path, only same-origin paths. |
| `/register` | public when enabled | Create a member account. Supports the same optional `next` path as sign-in. |
| `/invite/[token]` | public | Create an account or accept an invite. |
| `/` | session | Redirects to the last workspace visited, or the personal workspace if unavailable. |
| `/w/[workspace]` | member | Root folder. `?view=quick-notes`, `untagged`, `bookmarks`, `activity`, `trash`, or `tag` plus `?tag=`. |
| `/w/[workspace]/folder/[...path]` | member | Nested folder. `path` is folder ids from the root down. |
| `/w/[workspace]/note/[noteId]` | member who can read | Editor, or a read-only preview. Trash notes offer restore. |
| `/w/[workspace]/members` | member | Rename, invite, roles, pending invites, delete a team. |
| `/account` | session | Name and password. |
| `/notifications` | session | Private inbox, read state, and invitation actions. |
| `/admin` | app admin | Counts, registration setting, create user, instance invites, role, disable. |
| `/s/[slug]` | share rules | Shared note. Edit view plus write access shows the editor. |
| `/p/[site]` | public | Published folder site, or a standalone published note. |
| `/p/[site]/[...path]` | public | Nested folder listing or published page. |
| `GET /api/notifications/unread` | session | Returns `{ unread }` for the signed-in account. |
| `POST /api/notes/[noteId]` | workspace member | First save of a quick note. |
| `PATCH /api/notes/[noteId]` | session | Note body, title, tags, share, publication. |
| `POST /api/uploads` | session | Image upload, multipart `file` and optional `noteId`. |
| `GET /api/uploads/[id]` | public | The image bytes. |

The signed-in shell is `app/(app)/layout.tsx`: workspace switcher, the Search launcher, new note, nested folders, untagged, bookmarks, activity, trash, tags, and the user menu. The launcher searches commands and workspace metadata already loaded in the shell. From two characters, it also uses `searchWorkspace` to match note bodies in the active workspace.

Creating a note or folder happens in the folder that is open. Creating a note navigates to it. Wide screens open split view: CodeMirror 6 on the left (markdown language, autocomplete, indent, history) and a GFM preview on the right. Modes are split, editor, preview, book, and slides. Slides split the markdown on a line that is only `---`. Under 800px the first open is editor only.

## POST `/api/notes/[noteId]`

New quick notes open as unsaved drafts. The first save sends `{ workspace, content, title?, tags }`, where `workspace` is the slug. `content` or `title` must contain non-whitespace text. The response is `201` with `{ revision: 1 }`; later edits use PATCH.

## PATCH `/api/notes/[noteId]`

JSON body. `revision` is required. Send at least one of `content`, `title`, `tags`, `share`, or `publication`. The update matches that revision and increments it. A mismatch is `409` with `{ error, revision }`. Success is `{ revision, updatedAt, title, autoTitle }`.

New regular and quick notes derive their title from the first line when it is a Markdown heading (`#` through `######`, or a heading underlined with `=` or `-`). In automatic mode, a note without an opening heading is `Untitled`. Sending `title` explicitly makes the title manual, even if it matches the heading. Existing notes without `autoTitle` and duplicates keep their saved titles.

```json
{
  "revision": 3,
  "content": "# Hello",
  "title": "Hello",
  "tags": ["cooking"],
  "share": {
    "slug": "my_file",
    "view": "view",
    "read": "link",
    "write": "owner",
    "commentsEnabled": false
  },
  "publication": {
    "status": "published",
    "description": "",
    "topics": ["cooking"],
    "slug": "menu",
    "coverPath": "/api/uploads/...",
    "commentsEnabled": true
  }
}
```

Share slugs and public slugs are lowercase letters, numbers, dashes, and underscores, and do not start or end with a dash or underscore. An empty share slug clears the link. Content is limited to 500,000 characters. Titles are limited to 200. Images are PNG, JPEG, GIF, or WebP, up to 5 MB.

The editor debounces saves by about 700ms and also flushes on Cmd/Ctrl+S. It omits `title` while it follows the heading. Share and publish dialogs flush first, then PATCH with the new revision. The browser reloads after those dialogs save so the shell picks up the new slug.

`lib/collab/provider.ts` exports `CollabProvider` with `connect`, `disconnect`, and `broadcastLocal`. `localCollabProvider` does nothing. The editor calls it. A future provider can broadcast the revision; the document stays a markdown string plus `revision`. Do not add a CRDT until that work starts.

## Sharing and publishing

Share URL: `${APP_URL}/s/${shareSlug}`, for example `https://whackmd.skxv.dev/s/my_file`. The share view is the default presentation of that link: edit, view, book, or slides.

Publishing is separate and indexable (`robots` index, follow).

- A note with no published ancestor folder is a one-page site at `/p/${publication.slug}`.
- A folder with `siteSlug` and `publishedAt` is a site at `/p/${siteSlug}`. An optional index note is rendered there. Otherwise the page lists child folders and published notes.
- A published note inside that folder is `/p/${siteSlug}/...folder slugs.../${publication.slug}`.
- Notes in a published folder that are not published stay off the site and 404 if guessed.

Topics on a published note are also stored as tags. A cover is an upload URL.

## Server actions

Mutations that are forms or buttons live in `lib/server/mutations.ts` (`"use server"`). Next.js invokes them with POST. Document updates do not use these; they use PATCH. Nothing uses PUT.

| Action | Effect |
| --- | --- |
| `setupAdmin` | First user, then redirect. |
| `signIn` / `signOut` | Session cookie. |
| `acceptInvite` / `claimInvite` | New account from a token, or accept while signed in. |
| `saveAccount` | Name, and password when a new one is sent. |
| `createWorkspace` / `renameWorkspace` / `removeWorkspace` | Team workspaces. Delete removes notes, folders, memberships, and invites. |
| `inviteToWorkspace` | Add an existing user or create an email invite. Returns `{ added, link, emailed }`. |
| `removeWorkspaceMember` / `changeWorkspaceRole` | Owners cannot be removed if they are the last owner. Role changes are admin or member. |
| `searchUsers` | Name or email, up to 8. |
| `createFolder` / `renameFolder` / `deleteFolder` / `restoreFolder` | Nested folders. |
| `publishFolder` / `unpublishFolder` | Folder site. Owners and workspace admins. |
| `createNote` / `duplicateNote` / `deleteNote` / `restoreNote` | Notes. Duplicate clears share and publication. |
| `startQuickNote` | Reserves an ID for an unsaved quick-note draft without writing to the database. |
| `toggleBookmark` | Per user. |
| `searchWorkspace` | Titles, tags, bodies, and folder names. |
| `addComment` / `removeComment` | Discussion. Author or note manager can remove. |
| `createManagedUser` / `setUserRole` / `setUserDisabled` / `createInstanceInvite` / `revokeInvite` | Admin. An admin cannot disable or demote themselves. |

`lib/server/store.ts` holds the database work. `lib/server/queries.ts` holds reads. `getShellData` is cached per request and returns the user, workspaces, and each workspace's folders, visible notes (including trash), and bookmark ids. Note bodies are not in that payload.

## Editor and preview

CodeMirror extensions: line numbers, history, indent on input, tab indent, bracket matching, autocomplete, search, markdown with fenced-code languages, and the one-dark theme when the UI is dark. The toolbar calls the action registry.

Preview uses `react-markdown`, `remark-gfm` (tables, task lists, strikethrough), `rehype-sanitize`, then `rehype-highlight`. The comment toolbar button inserts `<!-- comment -->`. Discussion comments are the thread on shared and published pages.

## Files future work is likely to touch

- `proxy.ts` — boot and session redirects only. Authorization is repeated in the loaders.
- `lib/permissions.ts` — read, write, and manage.
- `lib/server/store.ts` — writes, including `patchNoteFor`.
- `lib/actions/definitions.ts` — commands.
- `lib/collab/provider.ts` — replace `localCollabProvider` for live collaboration.
- `components/note-editor.tsx` — editor, share dialog, publish dialog.
- `components/app-shell.tsx` and `components/workspace-sidebar.tsx` — shell.
- `app/p/[site]/[[...path]]/page.tsx` — public sites.
- `docker-compose.yml`, `Dockerfile`, `.env.example` — deployment.

Export of markdown or other formats is not started.
