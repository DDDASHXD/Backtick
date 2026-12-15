# Backtick

Self-hosted markdown workspaces: nested folders, a split markdown editor with synchronized scrolling, sharing, publishing, and an admin account. The stack is Next.js, shadcn/ui, Tailwind, MongoDB, and Hugeicons.

## Develop

```bash
cp .env.example .env
npm install
npm run dev
```

MongoDB has to be running at `MONGODB_URI`. The first visit asks for an admin user. Later accounts are created by an admin or by invite, unless an admin enables **Registration allowed** in Admin → Settings. When enabled, the sign-in page links to public registration.

Docker, with the database included:

```bash
docker compose -f docker-compose.dev.yml up --build
```

Production:

```bash
docker compose up --build
```

Set `SESSION_SECRET` and `APP_URL` in the environment. Details, routes, and the data model are in [API.md](API.md). Commands and shortcuts are in [actions.md](actions.md).

## Developer integrations

**Settings → Developer** manages API tokens, signed webhooks, and MCP.

- **API tokens** — Bearer auth for scripts and MCP clients.
- **Webhooks** — HTTPS callbacks when notes or folders change (workspace or folder scope).
- **MCP** — `/api/mcp` with OAuth (ChatGPT) or an API token (`npm run mcp` / Cursor). See [.cursor/mcp.json.example](.cursor/mcp.json.example).

Details: [API.md](API.md#developer-settings), [chatgpt-plugin/README.md](chatgpt-plugin/README.md).

## Image storage

Backtick stores note images on disk by default. To use AWS S3 or a compatible service such as Cloudflare R2 or MinIO, create a private bucket and open **Admin → Storage**, or set `S3_BUCKET` and the connection settings in [.env.example](.env.example). The connection test writes, reads, and deletes a small probe. See [S3 configuration and bucket permissions](API.md#s3-image-storage).

With S3 enabled, you can change your profile icon in **Account settings**. Workspace owners and admins can change the logo in **Workspace → General**. Drop images into the Markdown editor to upload them and insert Markdown at the drop position. Set `APP_URL` to your public Backtick origin to insert full URLs. Images are served through Backtick, so private notes and revoked share links retain their access controls.

## Upgrading to Backtick

Keep your existing MongoDB URI, S3 paths, and encryption secrets. The database defaults and object prefixes retain their original names so existing installations can still access their data.

Sign in again after upgrading. Browser preferences may reset, and saved links to individual headings now use the `#backtick-heading-` prefix. Update API clients and webhook receivers to use the [Backtick headers](API.md). Existing API tokens remain valid. For local MCP clients, use `BACKTICK_API_TOKEN`.

### Web Push notifications

Serve Backtick over HTTPS and set `APP_URL` to its public HTTPS origin. Optionally set `VAPID_SUBJECT` to a contact URI such as `mailto:admin@example.org`. Backtick generates its VAPID key pair on first use. Keep the MongoDB `push_keys` collection private and include it in backups.

Open **Settings → Notifications** on each device and enable push. On iOS or iPadOS 16.4 or newer, add Backtick to the Home Screen and launch it there first. On Android, use Chrome or Firefox. Signing out or letting the session expire stops delivery. Enable push again after signing back in.

To verify delivery, use another account to invite the first account, then open the alert and accept the invitation. Create, rename, move, trash and restore a shared note from the other account. Check that muted events and your own changes produce no alerts.

## Community plugins

See [plugin management, development and recovery](PLUGINS.md).
