![Backtick](docs/banner.png)

# Backtick

Backtick is a self-hosted Markdown workspace. Notes live in nested folders, the editor and preview scroll together, and the people you invite can share a note, publish a folder, or edit the same note at the same time.

## Features

- Workspaces with nested folders
- Split Markdown editor and synchronized preview
- Live collaborative editing and version history
- Share links and published folder sites
- Invites, roles, and an admin account
- Images on disk, or in S3-compatible storage
- API tokens, webhooks, and an MCP endpoint
- Web Push notifications
- Optional plugins

## Install

Install [Docker](https://docs.docker.com/get-docker/) with Docker Compose.

```bash
git clone https://github.com/DDDASHXD/Backtick.git
cd Backtick
docker compose up -d
```

This pulls `ghcr.io/dddashxd/backtick` and starts MongoDB beside it. The first start stores a database password and a session secret in the `secrets` volume. Open [http://localhost:3000](http://localhost:3000). The first visit creates the admin account. Further accounts are created by an admin or by invite. An admin can allow public registration under **Admin → Settings**.

Set `APP_URL` in `.env` when people open Backtick on a public domain, for example `https://notes.example.com`. Set `SESSION_SECRET` only when you want to choose that secret yourself. On this machine, `docker compose up` publishes port 3000. `BACKTICK_PORT` changes that host port. The Compose file itself only exposes container port 3000, so a reverse proxy can reach the app without binding a host port. The image tag is `BACKTICK_VERSION`, default `0.0.8`.

## Configuration

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public origin, such as `https://notes.example.com`. Defaults to `http://localhost:3000`. |
| `SESSION_SECRET` | Signs session cookies. Generated on first start when unset. |
| `BACKTICK_VERSION` | Image tag to pull. Default `0.0.8`. |
| `BACKTICK_PORT` | Host port. Default `3000`. |
| `TZ` | Container timezone. Default `UTC`. |

Optional SMTP, S3, GitHub OAuth, and Web Push settings are listed in [`.env.example`](.env.example).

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

MongoDB has to be running at `MONGODB_URI`.

```bash
cp .env.example .env
npm install
npm run dev
```

The development Compose file mounts the source tree and reloads on change. It publishes the app on port 3000 and MongoDB on port 27017.

```bash
docker compose -f docker-compose.dev.yml up --build
```

Commands and shortcuts are in [actions.md](actions.md). HTTP and MCP details are in [API.md](API.md).

---

### Use of AI

AI was heavily used in the development of Backtick. If this is a problem for you, i wholeheartedly understand. I believe the security, functionality and technology use in this project lives up to the correct standards for a self hosted platform like this, especially due to my experience with the technologies in use from before AI.
