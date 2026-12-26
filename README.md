![Backtick](docs/banner.png)

# Backtick

Backtick is a self-hosted Markdown workspace. Notes live in nested folders, the editor and preview scroll together, and the people you invite can share a note, publish a folder, or edit the same note at the same time.

## Features

- Workspaces with nested folders
- Split Markdown editor and synchronized preview
- Live collaborative editing and version history
- Account-wide **Shared with you**, read or edit access, and rotatable guest links
- Clickable Markdown links, internal note links and published folder sites
- Invites, roles, and an admin account
- Images on disk, or in S3-compatible storage
- API tokens, webhooks, and an MCP endpoint
- Web Push notifications
- Optional plugins

## Share and link documents

Open **Share** in a note or folder. Choose a person and their access level, or create a link. Direct shares appear in **Shared with you** across workspaces. Anyone with a new link can read or edit without signing in, depending on the selected permission. Rotate a link to retire the old URL. Existing custom addresses still require sign-in for editing.

Workspace owners and admins can share folders. Access follows every nested note and folder, including private notes and future additions. Folder editors can create notes and folders and edit or rename documents. They need separate permissions to move, delete or share items. Removing one grant leaves any other access in place.

Click a link in the visual editor to open it. Press Backspace immediately after a link to expose its source. Use `/internal-link` to insert `[[]]`, or `/link-document` to pick a note or plugin document by ID. Typed titles prefer the current folder. If no match exists, opening the link creates a note with that heading when you can create notes there. Linking to a document never grants access.

## Install

Install [Docker](https://docs.docker.com/get-docker/) with Docker Compose.

```bash
git clone https://github.com/DDDASHXD/Backtick.git
cd Backtick
docker compose up -d
```

This pulls the published app image and starts MongoDB and Meilisearch alongside it. The first start stores a database password and a session secret in the `secrets` volume. Open [http://localhost:3000](http://localhost:3000). The first visit creates the admin account. Further accounts are created by an admin or by invite. An admin can allow public registration under **Admin → Settings**.

Set `APP_URL` in `.env` when people open Backtick on a public domain, for example `https://notes.example.com`. Set `SESSION_SECRET` only when you want to choose that secret yourself. On this machine, `docker compose up` publishes port 3000. `BACKTICK_PORT` changes that host port. The Compose file itself only exposes container port 3000, so a reverse proxy such as Coolify can pull the published image and reach the app without binding a host port. For a local image build:

```bash
docker compose -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.build.yml up --build
```

## Configuration

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public origin, such as `https://notes.example.com`. Defaults to `http://localhost:3000`. |
| `SESSION_SECRET` | Signs session cookies. Generated on first start when unset. |
| `BACKTICK_VERSION` | Image tag. Default `0.0.25`. |
| `BACKTICK_PULL_POLICY` | Compose image policy. Default `missing`. Use `always` to pull the tag on every start. |
| `MEILI_MASTER_KEY` | Optional server-side key override, at least 16 bytes. Both Compose setups generate a persistent key by default. |
| `BACKTICK_PORT` | Host port. Default `3000`. |
| `TZ` | Container timezone. Default `UTC`. |

Optional SMTP, S3, GitHub OAuth, Web Push, and anonymous statistics settings are listed in [`.env.example`](.env.example). An admin can also opt out of statistics under **Admin → Overview**.

### Search

Both Compose setups configure the internal address `http://meilisearch:7700` and wait for a healthy service. The search port stays private. No manual index setup is needed. Meilisearch stores searchable note text, titles and tags. Protect its data volume like the MongoDB volume.

The collaboration process indexes existing notes on startup, polls for saved changes every 1.5 seconds and reconciles the full ID list every minute. Search results may lag saves briefly. Each hit is checked against MongoDB before display. After restoring MongoDB into an empty search volume the index rebuilds automatically. Use a separate `MEILI_INDEX` per database if sharing an external server.

### Email

When `SMTP_HOST` is set, Backtick emails workspace invites. Otherwise the invite screen shows a link to copy.

### Images

Note images, profile icons, and workspace logos are stored on disk in the `uploads` volume. To use AWS S3, Cloudflare R2, MinIO, or another S3-compatible service, create a private bucket and open **Admin → Storage**, or set the `S3_*` variables in `.env`. The connection test writes, reads, and deletes a small probe. Images are served through Backtick, so private notes and revoked share links keep their access rules.

### Web Push

Serve Backtick over HTTPS and set `APP_URL` to that `https://` origin. `VAPID_SUBJECT` is an optional contact URI such as `mailto:admin@example.org`. Backtick generates its VAPID key pair on first use and stores it in MongoDB.

Each person turns push on under **Settings → Notifications**. On iOS or iPadOS 16.4 or newer, add Backtick to the Home Screen and open it from there. On Android, use Chrome or Firefox. Signing out stops delivery until push is enabled again.

### Plugins

Instance administrators can install plugins from **Admin → Plugin store**. Packages are stored in the `plugins` volume. See [PLUGINS.md](PLUGINS.md) for install, authoring, and recovery. Set `BACKTICK_SAFE_MODE=true` and recreate the containers to start with plugins disabled.

## Backups

Back up these volumes together:

- `mongodb_data`
- `uploads`
- `plugins`
- `secrets` (database password and session secret)
- `search_key` (generated Meilisearch key)

The session secret decrypts credentials saved in the admin UI. Restoring the database without the same `secrets` volume leaves those saved credentials unreadable.

```bash
docker compose exec mongodb mongodump \
  --username backtick \
  --password "$(docker compose exec -T mongodb tr -d '\n\r' < /run/secrets/mongo_password)" \
  --authenticationDatabase admin \
  --archive > backtick.archive
```

## Update

```bash
git pull
docker compose pull
docker compose up -d
```

Take a backup first.

## Development

Use Node 22.15 or newer and pnpm 10. The app lives in `apps/web`. `.env`, `data/`, and `uploads/` stay at the repository root.

For development outside Compose, run MongoDB and Meilisearch and configure `MONGODB_URI`, `MEILI_HOST` and `MEILI_MASTER_KEY` in `.env`.

```bash
nvm use
cp .env.example .env
pnpm install
# Configure the database and search connection in .env first.
pnpm dev
```

`pnpm dev:docs` starts the documentation site on port 3002. `pnpm build`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` run through Turborepo.

The development Compose file mounts the source tree and reloads on change. It publishes the app on port 3000 and MongoDB on port 27017.

```bash
docker compose -f docker-compose.dev.yml up --build
```

The docs image is independent of MongoDB and Meilisearch:

```bash
docker compose -f docker-compose.docs.yml up --build
```

Commands and shortcuts are in [docs/actions.md](docs/actions.md). HTTP and MCP details are in [API.md](API.md). Contributor notes for the monorepo move are in [MIGRATION.md](MIGRATION.md).

---

### Use of AI

AI was heavily used in the development of Backtick. If this is a problem for you, i wholeheartedly understand. I believe the security, functionality and technology use in this project lives up to the correct standards for a self hosted platform like this, especially due to my experience with the technologies in use from before AI.
