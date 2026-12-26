# Backtick

Self-hosted markdown workspaces. The app is a Next.js 16 App Router project with shadcn/ui, Tailwind CSS 4, MongoDB, and Hugeicons. Package manager is pnpm. React components in the app are arrow functions and use `React.useState` / `React.useEffect`. New files use dash-case names.

Live collaboration uses Yjs + Hocuspocus on `/_collab` (same origin via the production gateway). Version history is stored in MongoDB (`note_versions`). Export is not implemented.

## Run

Local, with MongoDB already reachable at `MONGODB_URI`:

```bash
pnpm install
pnpm dev
```

Copy `.env.example` to `.env` first. Without `SESSION_SECRET`, development falls back to `backtick-dev-session-secret`. Production refuses to start signing sessions without `SESSION_SECRET`.

Docker development (source mounted, MongoDB on port 27017):

```bash
docker compose -f docker-compose.dev.yml up --build
```

Production image `backtick` (no host port, for a reverse proxy such as Coolify):

```bash
docker compose up -d
```

That pulls `ghcr.io/dddashxd/backtick`. Build from this checkout with `docker-compose.build.yml`.

`Dockerfile` builds a Next.js `output: "standalone"` server with pnpm and Turborepo prune. The entrypoint creates `/data/uploads` and drops to the `nextjs` user. Dev compose uses `pnpm install` and `pnpm dev`.

## Environment

| Name | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | yes in Docker | Default locally is `mongodb://whackmd:whackmd@127.0.0.1:27017/whackmd?authSource=admin`. |
| `SESSION_SECRET` | yes in production | HMAC key for the session cookie. |
| `APP_URL` | required in production | Public HTTPS origin for invite links, OAuth/MCP metadata, and absolute URLs, for example `https://backtick.skxv.dev`. Coolify’s `COOLIFY_URL` / `COOLIFY_FQDN` are used as fallbacks. OAuth discovery also follows `X-Forwarded-Host` / `X-Forwarded-Proto`. |
| `UPLOAD_DIR` | no | Local note image files (including legacy uploads). Default `uploads`. Docker production uses `/data/uploads`. |
| `SMTP_HOST` | no | When set, invites are emailed. Otherwise the UI shows a copyable link. |
| `SMTP_PORT` | no | Default `587`. Port `465` or `SMTP_SECURE=true` uses TLS. |
| `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | no | SMTP auth and From address. |

There is no `ADMIN_PASSWORD`. The first boot creates the admin in the browser.

### S3 image storage

Create a **private** bucket and grant Backtick S3 `GetObject`, `PutObject`, and `DeleteObject` on `whackmd/images/*` and `whackmd/probes/*`. A bucket-wide list permission or public read access is not needed. An instance admin can enter the settings under **Admin → Storage** and test the connection before enabling it. For R2, enter the account's S3 API endpoint and use region `auto`. For MinIO, enter its S3 API endpoint (not the console), and enable path-style URLs if needed.

| Name | Purpose |
| --- | --- |
| `S3_BUCKET` | Private bucket used for new images. |
| `S3_REGION` | Bucket region. Defaults to `AWS_REGION` or `us-east-1`. |
| `S3_ENDPOINT` | Optional S3 API origin for a compatible provider; omit for AWS. |
| `S3_FORCE_PATH_STYLE` | `true` for providers that need bucket names in paths. Default `false`. |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_SESSION_TOKEN` | Optional environment credentials. Provide both keys or leave both unset for the AWS SDK credential chain. Set a token only for temporary credentials. |
| `S3_ENABLED` | `false` stops new S3 uploads without removing a configured environment connection. Defaults to `true` when S3 connection variables are set. |
| `S3_SETTINGS_KEY` | Optional stable secret for encrypting Admin → Storage credentials independently of `SESSION_SECRET`. Set it before saving credentials if you plan to rotate the session secret. Keep the encryption secret available when restoring a database backup. |
| `S3_TRUSTED_ENDPOINT` | Optional exact S3 API origin to allow a private or plain HTTP endpoint in the admin UI. Public HTTPS endpoints do not require it. Endpoints configured entirely through environment variables are already trusted by the operator. |

After setup, **Admin → Storage** shows the saved connection and its status. Use **Test connection** to check it, **Edit** to update credentials and connection options, or **Disable** to stop new S3 uploads while keeping the connection available to re-enable. To switch the bucket or endpoint, **Remove** the connection and set up a new one. Removal clears the current connection and retains its encrypted details for serving existing images; it does not delete or move objects. Keep the old bucket and credentials working while those images are in use.

The Compose services load `.env` at runtime. Environment connection settings take precedence and are read-only in the admin UI. For an environment-only connection, keep its bucket and endpoint configured when disabling writes. Changing an environment-only destination requires keeping an equivalent saved connection for the old destination, or migrating its files and metadata; replacing the variables alone does not move or reconnect existing objects. A failed S3 write returns an error; it never silently writes to disk. When S3 is disabled or removed, new note images use disk. Keep the disk volume for legacy images.

New cover uploads use S3 when enabled. Publishing or updating a live page also copies a Backtick cover that was previously stored on disk to S3 without changing its URL. If the copy fails, the page's publication settings are not changed. Published pages and covers are still served by Backtick; S3 objects stay private.

Under **Admin → Storage → Upload limits**, set the per-file limit to 1–50 MB (MiB), default 5. This setting applies to new note images, publication covers, profile icons, and workspace logos, even if S3 is managed by environment variables or disabled. It doesn't affect existing images. A reverse proxy or hosting provider may impose a lower request size limit; allow enough room for multipart headers.

## Boot and accounts

Public registration is off by default. An admin can enable it in Admin → Settings. `proxy.ts` runs on the Node.js runtime.

- Zero users: every page redirects to `/setup`. That form creates the admin, a personal workspace, and a session.
- After that, `/setup` redirects to `/sign-in`.
- Missing session cookie on a private path redirects to `/sign-in?next=...`.
- `/admin` loads the session from MongoDB and redirects non-admins home.
- When registration is enabled, `/sign-in` links to `/register`. A successful registration creates a member account, starts a session, and opens the personal workspace or the requested local page.

The cookie is `backtick_session`. Its value is `base64url(json).hmac`. The JSON is `{ sid, role, exp }`. `sid` is the session document id, not the user id. The cookie is httpOnly, SameSite lax, and a month long. Pages still load the session and user from MongoDB. A disabled user has no session and cannot sign in.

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

The importer copies nested and empty folders, note placement, raw Markdown, titles, and tags. Existing folders and notes are never matched by name or overwritten; importing the same source again skips items already copied. Imported notes are unpublished. By default they grant workspace members read and write access; uncheck that option to keep them private to the importer and workspace owners/admins. Sharing and publishing remain note-manager actions. Notes that HackMD no longer makes available are reported as skipped. HackMD-hosted images and note links remain in the Markdown as-is. Memberships, comments, and edit history are not copied.

Progress is saved in batches. If the import is paused or hits HackMD's rate limit, the person who started it can reopen the destination workspace settings and resume with a token from the same HackMD account. Tokens are never stored. Ending an import keeps anything already added.

## Collections

Database name comes from `MONGODB_URI` (`whackmd` in the compose files). Indexes are created on first connection in `lib/db.ts`.

`users`: `name`, `email` (unique), `emailUnverified` (true for self-registered accounts), `passwordHash`, `role`, `disabled`, `createdAt`, and an optional private S3 `avatar` reference.

`settings`: singleton with `_id: "instance"`, `registrationAllowed` (defaults to false when missing), optional S3 `storage` settings, `storageArchive` for removed S3 destinations still used by existing images (both store encrypted credentials), optional `imageUploadLimitMb` (defaults to 5), a permanent `instanceId`, `telemetryAllowed` (defaults to true when missing), and `lastHeartbeatAt`.

`sessions`: `userId`, `expiresAt`, `createdAt`.

`workspaces`: `name`, `slug` (unique), `ownerId`, `kind` (`personal` or `team`), `createdAt`, and an optional private S3 `logo` reference.

`memberships`: `workspaceId`, `userId` (unique together), `role`, `createdAt`.

`hackmd-imports`: source and destination IDs, a folder and note inventory, progress counters, and a short processing lease. Pending jobs expire after 30 days of inactivity; imported content is retained.

`folders`: `workspaceId`, `parentId` (null at the workspace root), `name`, `slug` (unique among living siblings), `siteSlug` (unique when it is a string), `siteOffline` (optional; marks a site that retains its address while offline), `siteIndexNoteId`, `publishedAt`, `createdAt`, `updatedAt`, `deletedAt`. Nesting is unlimited.

`notes`: `workspaceId`, `folderId`, `quick` (optional; true for quick notes), `title`, `autoTitle` (optional; true while the title follows the opening heading), `content` (markdown string), `tags`, `createdBy`, `revision` (integer, starts at 1), `shareSlug` (unique when it is a string), `shareView` (`edit`, `view`, `book`, `slide`), `readPermission` and `writePermission` (`owner`, `workspace`, `link`), `commentsEnabled` (share discussion), `publication` or null, optional `attachmentIds` (images inherited from a duplicated note), timestamps, `deletedAt`.

Quick notes have no folder and appear in the workspace's Quick notes library instead of its root file list. Other library filters and note permissions still apply. Existing notes without a `quick` field remain regular notes.

`publication`: `status` (`draft` or `published`), `description`, `coverPath`, `topics`, `slug`, `publishedAt`, `commentsEnabled` (public discussion; defaults off if absent), and optional `title`, `indexable`, `showAuthor`, `showTopics`, `commentAudience`.

`comments`: `noteId`, `userId`, `body`, `createdAt`, `surface` (`share` or `publication`; legacy comments without a surface are share comments).

`invites`: `email`, `kind` (`instance` or `workspace`), `workspaceId`, `role`, `token` (unique), `invitedBy`, `recipientId` (optional account ID for in-app invitations), `openKey` (unique while pending for new invitations), `expiresAt`, `acceptedAt`, `declinedAt`, `createdAt`. A temporary `claim` prevents simultaneous redemption and revocation.

`notifications`: `recipientId`, `title`, `body`, `createdAt`, nullable `readAt`, optional unique `dedupeKey`, and a typed `event` payload. Invitation events reference the invite by ID so the inbox can show its current state.

`bookmarks`: `userId`, `noteId` (unique together), `createdAt`.

`uploads`: `userId`, `noteId` (nullable), optional `draftNoteId` (quick-note reservation), `contentType`, `createdAt`, and optional S3 `location`. Without `location`, the bytes live at `UPLOAD_DIR/<id>`. Knowing the ID alone does not grant access.

Trash is `deletedAt`. Deleting a folder stamps that folder, its descendants, and the notes inside them with one time. Restore brings back rows with that same stamp. A note whose folder is still in the trash cannot be restored on its own.

## Permissions

Read:

- `link`: anyone, including anonymous visitors of `/s/[slug]`.
- `workspace`: members, plus the creator and workspace owners/admins.
- `owner`: the creator and workspace owners/admins.

New notes and duplicates default to `workspace` read and write, so every workspace member can open and edit them. Folders are already shared with the whole workspace. A one-shot startup migration opens existing notes that still had the old note-manager-only default (`owner`/`owner`) the same way; notes you later restrict to **Note managers** stay private.

Write cannot be wider than read (`owner` < `workspace` < `link`). `link` write still requires a signed-in account. Anonymous visitors can read a link-shared note; an Edit link falls back to View if they cannot edit. The note author and workspace owners and admins are **Note managers** and retain read and write access. A share link is not a named note invitation.

Share and publish settings require the creator or a workspace owner/admin (`canManageNote`). Ordinary members with write access cannot enable share links or publish. App admins are not members of every workspace and do not bypass note permissions. They see counts and manage accounts.

A live publication is world-readable at `/p/...` even when the note's share scope is Note managers or the publication opts out of search indexing. `/s/[slug]` still follows the share scope.

Share and publication discussions have separate switches and threads. Anyone who can reach the relevant page can read its enabled discussion. Posting requires sign-in and public publications can further restrict posting to workspace members or note managers. Authors can remove their own comments, and note managers can moderate. A legacy share discussion does not become public when the note is published.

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
| `/settings/editor` | session | Markdown source theme, font size, and writing options. |
| `/settings/behaviour` | session | Choose the default view for editable notes. |
| `/notifications` | session | Private inbox, read state, and invitation actions. |
| `/admin` | app admin | Counts, registration setting, anonymous statistics opt-out, create user, instance invites, role, disable. |
| `GET /api/instance-stats` | public on the collector | `{ count }` of instances with a heartbeat in the last 7 days. |
| `POST /api/instance-stats` | public on the collector | Accepts `{ instanceId, version }` and upserts the NocoDB row. |
| `/s/[slug]` | share rules | Shared note. The saved mode sets the default; Edit is only offered on an Edit link to a signed-in user with write access. |
| `/p/[site]` | public | Published folder site, or a standalone published note. |
| `/p/[site]/[...path]` | public | Nested folder listing or published page. |
| `GET /api/notifications/unread` | session | Returns `{ unread }` for the signed-in account. |
| `GET`, `PATCH /api/account/appearance` | session | Read or update the signed-in account's appearance and editor preferences. |
| `GET /api/notes/[noteId]?addressType=share\|publication&slug=<slug>` | note manager | Checks whether the proposed address is available to this note. |
| `POST /api/notes/[noteId]` | workspace member | First save of a quick note. |
| `PATCH /api/notes/[noteId]` | session | Note body, title, tags, share, publication. |
| `POST /api/uploads` | session | Image upload, multipart `file`, optional `noteId` or `draftNoteId`, and optional `shareSlug`. |
| `GET /api/uploads/[id]` | attachment scope | Image bytes if the current note, share, or publication context allows them. |
| `PATCH /api/identity-images/[kind]/[ownerId]` | profile owner or workspace owner/admin | Replace with multipart `file`, or remove with multipart `remove=true`. `kind` is `account` or `workspace`. |
| `GET /api/identity-images/[kind]/[ownerId]/[imageId]` | profile owner or relevant workspace member | Private, versioned icon or logo bytes. |

The signed-in shell is `app/(app)/layout.tsx`: workspace switcher, the Search launcher, new note, nested folders, untagged, bookmarks, activity, trash, tags, and the user menu. The launcher searches commands and workspace metadata already loaded in the shell. From two characters, `paletteNotes` queries Meilisearch for the active workspace. MongoDB verifies access and the indexed revision before the server returns ranked IDs and short excerpts.

Creating a note or folder happens in the folder that is open. Creating a note navigates to it. Editable notes open in the account's default editor view. Preview opens the visual editor by default on desktop and mobile. Split stacks the Markdown source and visual editor on narrow screens. Switching views in an open note does not change the account default. Slides split on `---` lines outside fenced code, after removing leading YAML frontmatter.

## GET and PATCH `/api/account/appearance`

Returns `{ userId, snapshot: { revision, preferences } }` for the signed-in account. PATCH requires `X-Backtick-Account` to match that account ID and updates only the fields in its JSON body. Account preferences are cached per account in localStorage and rechecked while the app is visible.

Editor options apply to the Markdown source, not the rendered preview. `editorTheme` accepts `app`, `light`, `dark`, or `sepia`; `editorFontSize` accepts `app`, `small`, `default`, `large`, or `extra-large`. `app` follows the app's theme or text scale. `editorLineNumbers`, `editorLineWrap`, `editorHighlightActiveLine`, and `editorSpellcheck` are booleans. Existing accounts keep their line-number choice and inherit the defaults for new settings.

`defaultDesktopEditorView` and `defaultMobileEditorView` each accept `preview`, `split`, or `editor`. Both default to `preview`. A saved legacy `defaultEditorView` applies to devices without a separate choice.

## POST `/api/notes/[noteId]`

New quick notes open as unsaved drafts. The first save sends `{ workspace, content, title?, tags }`, where `workspace` is the slug. `content` or `title` must contain non-whitespace text. The response is `201` with `{ revision: 1 }`; later edits use PATCH.

## GET `/api/notes/[noteId]`

Use `addressType=share` or `addressType=publication` and `slug=<slug>` to check an address without saving or reserving it. Only a signed-in note manager can check. The response is `{ available: boolean }` with `Cache-Control: private, no-store`. The note can keep its own address. Publication checks use the note's current folder and site; PATCH still checks for conflicts at save time. Invalid inputs return `400`; a missing or unmanaged note returns `404`.

## PATCH `/api/notes/[noteId]`

JSON body. `revision` is required. Send at least one of `content`, `title`, `tags`, `share`, or `publication`. The update matches that revision and increments it. A revision mismatch is `409` with `{ error, revision }`. Success includes `{ revision, updatedAt, title, autoTitle }`. A share or publication update also returns the saved `shareSlug`, `shareView`, `readPermission`, `writePermission`, `commentsEnabled`, `published`, `publicationSlug`, `publicationDescription`, `publicationCover`, `publicationTopics`, `publicationCommentsEnabled`, `publicationTitle`, `publicationIndexable`, `publicationShowAuthor`, `publicationShowTopics`, `publicationCommentAudience`, `publicPath`, `workspaceNotePath`, and `tags`. `publicPath` is the calculated canonical publication path; it is `null` for drafts and notes in offline sites. A calculated path can still fail to resolve for legacy collisions.

For a signed-in editor outside the note's workspace who is not the author, send `X-Backtick-Share: <current-share-slug>` to update `content`, `title`, or `tags`. The server also requires the current link to open in Edit and the note to grant link write access. A stale slug or a read-only link does not authorize edits; the header does not replace the session or grant permission to manage sharing or publication. Workspace members still need normal write permission but do not need this header.

New regular and quick notes derive their title from an opening Markdown heading (`#` through `######`, or a heading underlined with `=` or `-`), ignoring leading YAML frontmatter. In automatic mode, a note without an opening heading is `Untitled`. Sending `title` explicitly makes the title manual, even if it matches the heading. Existing notes without `autoTitle` and duplicates keep their saved titles.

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
    "coverPath": null,
    "commentsEnabled": true,
    "title": "Summer menu",
    "indexable": false,
    "showAuthor": true,
    "showTopics": false,
    "commentAudience": "workspace"
  }
}
```

Share and public slugs use up to 80 lowercase letters or digits separated by single dashes or underscores. Send a `null` or empty share slug to clear the link. Set publication `status` to `draft` to take the public page down while retaining the metadata you send. The two comment flags control different discussions. Content is limited to 500,000 characters and titles to 200.

Within `publication`, `title`, `indexable`, `showAuthor`, `showTopics`, and `commentAudience` are optional; omitting one keeps its saved value. A blank publication title uses the workspace note title without changing it. `indexable`, `showAuthor`, and `showTopics` default to `true`. `commentAudience` is `signed-in` (the default), `workspace`, or `managers`.

Saved notes join a Yjs room after `POST /api/notes/[noteId]/collab-token`. Content syncs over WebSocket; the collab server debounces flushes into `notes.content` / `revision`. Title and tags still PATCH through `/api/notes/[noteId]`. Unsaved quick drafts keep the previous REST autosave until the first create. Share and publication saves wait for in-flight image uploads and pending edits, refresh revision via `GET /api/notes/[noteId]/state` when live, then PATCH settings.

### Collaboration

- `POST /api/notes/[noteId]/collab-token` — `{ token, room, wsUrl, canWrite, user }`. Optional `{ shareSlug }` / `x-backtick-share` for edit-link writers.
- Browser connects to `ws(s)://<host>/_collab` (override with `NEXT_PUBLIC_COLLAB_WS_URL` in local next-dev).
- Production Docker runs Next on `:3001`, Hocuspocus on `:1234`, and a gateway on `:3000` that upgrades `/_collab`. Reuses `MONGODB_URI` and `SESSION_SECRET`.

### Version history

- `GET /api/notes/[noteId]/versions` — list summaries.
- `POST /api/notes/[noteId]/versions` — `{ label }` named snapshot of the current note body.
- `GET /api/notes/[noteId]/versions/[versionId]` — full content.
- `POST /api/notes/[noteId]/versions/[versionId]/restore` — restore (append-only; writes a new auto snapshot). Live rooms receive the content via the collab server.
- `GET /api/notes/[noteId]/line-history?line=N` — per-line edit history (HackMD-style). Returns `{ line, edits: [{ versionId, createdAt, createdBy, text, previousText, author }] }` newest-first, derived by aligning the current line through saved snapshots.

## Uploads

`POST /api/uploads` accepts multipart `file` (PNG, JPEG, GIF, or WebP). Files above the instance upload limit return `413`. Use `noteId` to attach it to a writable note. An external Edit-link editor also sends the current `shareSlug`. An unsaved quick note sends `draftNoteId` so its upload belongs to that draft even if it finishes after the first save. The response is `{ url: "/api/uploads/<id>" }`. Store that bare path or its absolute equivalent on `APP_URL` in Markdown or as the publication `coverPath`, without reader query parameters. A newly selected cover must belong to the note. Set `APP_URL` to the canonical Backtick origin for absolute URLs on image drops; without it, drops insert a relative path.

Readers append at most one context to `GET /api/uploads/<id>`:

- `?note=<noteId>` for a signed-in workspace reader or note author who can read the specified note. The upload must belong to that note.
- `?share=<shareSlug>` for a current, readable share link. The image must belong to the note and be referenced as an image in its saved Markdown.
- `?publication=<encodedCanonicalPath>` for a live public page, for example `?publication=%2Fp%2Fdocs%2Fgetting-started`. The image must belong to the note and be referenced in its saved Markdown or be its saved publication cover. Use the site root for a site index note.

A bare request requires a session and is limited to the uploader or an authorized workspace reader of the bound note. Unbound legacy uploads are attributed to a note only when the uploader is the note's creator; a legacy image whose ownership cannot be established may need to be uploaded again. Missing and unauthorized requests return `404`. The route serves both private and public requests with `Cache-Control: private, no-store`; a disabled share or offline publication stops subsequent fetches through that scope, but cannot recall copies already downloaded.

## Sharing and publishing

1. In a saved note, open **Share**. Set an address, **Open in**, read/write scopes, and whether to allow share comments. Select **Enable link** or **Save sharing**. With no existing link, clear the suggested address and use **Save access** to change scopes without enabling `/s/...`. **Disable link** confirms removal of the URL without changing workspace access or publication.
2. To publish, open **More note actions → Publish** (or **Publication settings**). Set the address, description, cover, comma-separated topics, and the separate public comment switch. Use the private preview and **Save draft**, or **Publish** to make it public and indexable. This is a live page, not a snapshot: future saved note edits appear without republishing. **Unpublish** takes down the public page and retains the saved publication settings, note, and any share link.
3. Workspace owners and admins can open **Manage site** on a folder. The **Settings** tab has a live address check, public title and description, a home page picker, and a private preview. Choose **Generated page list** or an eligible published note as the home page, then select **Publish site**. The indexing switch applies to this site and its pages, but does not restrict access.
4. Publishing a folder does not publish its notes. The **Pages** tab shows both published and unpublished notes; **Open Publish** goes directly to the note’s Publish tab. The site includes only individually published notes in its folder tree, excluding pages managed by independent nested sites.

Dialog URL previews are tentative; **Copy** and **Open** use the saved share URL or live publication URL on the current browser origin. For a folder site they are available for the committed online address only. A successful address change replaces the old link; it does not create a redirect from the previous slug.

`/s/${shareSlug}` is marked `noindex, nofollow`; it is not a publication, even when anyone with the link can read it. Its reader offers **View** (article), **Book** (single-note reading layout), and **Slides**, with **Edit** only where eligible. The saved mode is the default. Use `?view=view`, `?view=book`, `?view=slide` (also `slides`), or `?view=edit` to request a mode; this does not change permissions. A Markdown HTML comment is not a discussion.

- A published note outside a configured site is a standalone article at `/p/${publication.slug}`. Live publications send index/follow and canonical, Open Graph, and Twitter metadata.
- A folder site is `/p/${siteSlug}`. Its pages use `/p/${siteSlug}/...folder slugs.../${publication.slug}`. An eligible index note uses the site root as its canonical URL; its page URL redirects there. If the index stops being eligible, the site shows the generated list.
- `GET /api/workspaces/[workspace]/folders/[folderId]/address?slug=...` returns `{ available }` for a workspace owner or admin with access to that folder, or `404`. The result is not cacheable and does not reserve the address. Publishing checks availability again.
- The site generates a sidebar or mobile **Browse documentation** menu, breadcrumbs, and folder overviews for its entire folder tree, including empty subfolders. Subfolder names are public when the site is live; unpublished notes are not exposed. Previous/next links order the published pages. Articles provide **On this page** links and heading permalinks. Independently managed nested sites remain separate. This is not a curated multi-note Book.
- **Take offline** stops serving the folder site's pages without changing its saved address, index, or the notes' publication statuses. Its pages do not fall back to standalone URLs or an ancestor site. **Publish site** brings them back online; independent nested sites and `/s/...` links are unaffected.
- New saves reject conflicting public addresses. Legacy ambiguous note routes can be hidden or return `404` rather than choosing a note, and an existing folder route wins over a conflicting legacy page. A folder taken offline under the old behavior does not take ownership of public pages until it is published with the current controls.

Topics on a published note are also stored as tags.

## Server actions

Mutations that are forms or buttons live in `lib/server/mutations.ts` (`"use server"`). Next.js invokes them with POST. Document updates do not use these; they use PATCH. Nothing uses PUT.

| Action | Effect |
| --- | --- |
| `setupAdmin` | First user, then redirect. |
| `signIn` / `signOut` | Session cookie. |
| `acceptInvite` / `claimInvite` | New account from a token, or accept while signed in. |
| `saveAccount` | Name, and password when a new one is sent. |
| `createWorkspace` / `renameWorkspace` / `removeWorkspace` | Team workspaces. Only owners can delete a team. Delete removes notes, folders, memberships, and invites. |
| `inviteToWorkspace` | Add an existing user or create an email invite. Returns `{ added, link, emailed }`. |
| `leaveWorkspace` | Members and admins can remove their own membership in a personal or team workspace. |
| `removeWorkspaceMember` / `changeWorkspaceRole` | Owners cannot be removed if they are the last owner. Role changes are admin or member. |
| `searchUsers` | Name or email, up to 8. |
| `createFolder` / `renameFolder` / `deleteFolder` / `restoreFolder` | Nested folders. |
| `publishFolder` / `unpublishFolder` | Bring a folder site online or take it offline while retaining its address, home page, and site settings. Workspace owners and admins. |
| `createNote` / `duplicateNote` / `deleteNote` / `restoreNote` | Notes. Duplicate clears share and publication. |
| `startQuickNote` | Reserves an ID for an unsaved quick-note draft without writing to the database. |
| `toggleBookmark` | Per user. |
| `searchWorkspace` | Titles, tags, bodies, and folder names. |
| `addComment` / `removeComment` | Share or publication discussion, checked against the current share slug or canonical publication path. Author or note manager can remove. |
| `createManagedUser` / `setUserRole` / `setUserDisabled` / `createInstanceInvite` / `revokeInvite` | Admin. An admin cannot disable or demote themselves. |

`lib/server/store.ts` holds the database work. `lib/server/queries.ts` holds reads. `getShellData` is cached per request and returns the user, workspaces, and each workspace's folders, visible notes (including trash), and bookmark ids. Note bodies are not in that payload.

## Editor and preview

CodeMirror extensions: line numbers, history, indent on input, tab indent, bracket matching, autocomplete, search, markdown with fenced-code languages, and the one-dark theme when the UI is dark. The toolbar calls the action registry.

Preview uses `react-markdown`, `remark-gfm` (tables, task lists, strikethrough), `rehype-sanitize`, then `rehype-highlight`. Leading YAML frontmatter is kept in the source but hidden in rendered views and does not configure the note. The comment toolbar button inserts `<!-- comment -->`; share and publication discussions are separate from Markdown and from each other.

## Files future work is likely to touch

- `proxy.ts` — boot and session redirects only. Authorization is repeated in the loaders.
- `lib/permissions.ts` — read, write, and manage.
- `lib/server/store.ts` — writes, including `patchNoteFor`.
- `lib/actions/definitions.ts` — commands.
- `lib/collab/*`, `server/collab-listen.ts`, `server/gateway.ts` — live collaboration.
- `components/note-editor.tsx`, `components/note-version-history.tsx` — editor and history UI.
- `components/note-author-dialogs.tsx` — share/publication controls.
- `components/app-shell.tsx` and `components/workspace-sidebar.tsx` — shell.
- `app/p/[site]/[[...path]]/page.tsx` — public sites.
- `docker-compose.yml`, `Dockerfile`, `docker-entrypoint.sh`, `.env.example` — deployment.

Export of markdown or other formats is not started.

## Developer settings

**Settings → Developer** covers API tokens, webhooks, and MCP.

### Webhooks

Workspace owners and admins can create signed webhooks scoped to an entire workspace or one folder (including subfolders). When a note or folder in scope changes, Backtick `POST`s a small JSON event (no Markdown body) to your HTTPS URL.

| Header | Purpose |
| --- | --- |
| `X-Backtick-Event` | Event type (`ping`, `note.created`, `note.updated`, `note.trashed`, `note.restored`, `folder.created`, `folder.updated`, `folder.trashed`, `folder.restored`) |
| `X-Backtick-Delivery` | Delivery id |
| `X-Backtick-Signature` | `sha256=` + HMAC-SHA256 hex of the raw body using the webhook secret |

The signing secret is shown once at creation. Scope cannot be changed afterward—delete and recreate. Recent deliveries are kept for 30 days. Point the URL at a receiver you control (not Slack/Discord directly).

## MCP and AI clients

Backtick hosts a permission-scoped MCP server so ChatGPT, Cursor, Claude, Codex, and other MCP clients can use the same workspaces and notes as the signed-in user.

### Endpoints

| Path | Purpose |
| --- | --- |
| `POST/GET /api/mcp` | Streamable HTTP MCP. Requires `Authorization: Bearer` (OAuth access token or API token). |
| `GET /.well-known/oauth-protected-resource` | RFC 9728 resource metadata for ChatGPT OAuth discovery. |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 authorization server metadata. |
| `GET /oauth/authorize` | Sign-in + consent (PKCE `S256`). |
| `POST /oauth/token` | Authorization-code and refresh-token exchange. |
| `POST /oauth/revoke` | Refresh-token revocation. |

Set `APP_URL` to the public HTTPS origin clients will use. Optional `OAUTH_ACCESS_TOKEN_TTL` (seconds, 60–86400, default 3600).

### Auth

- **OAuth 2.1** (ChatGPT custom MCP / plugins): authorization code + PKCE, CIMD-friendly (`token_endpoint_auth_methods_supported: ["none"]`). Scopes: `notes:read`, `notes:write`.
- **API tokens** (Settings → Developer): prefix `bt_`, hashed at rest, revocable, optional expiry. Send as `Authorization: Bearer bt_…`.

### Tools

`list_workspaces`, `list_folders`, `list_notes`, `search_notes`, `get_note`, `create_note`, `update_note`, `create_folder`, `trash_note`. Write tools require `notes:write`. Trash is marked destructive for client confirmation.

### Local stdio

`pnpm mcp` loads `.env`, verifies `BACKTICK_API_TOKEN` against MongoDB, and serves the same tools over stdio. Example Cursor config: [.cursor/mcp.json.example](.cursor/mcp.json.example).
