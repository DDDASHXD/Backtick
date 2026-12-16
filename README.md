![Backtick](docs/banner.jpg)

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
cp .env.example .env
```

Set `SESSION_SECRET` in `.env` to a long random string:

```bash
openssl rand -base64 32
```

Set `APP_URL` to the origin you open in the browser. On the machine running Docker that is `http://localhost:3000`. On a server, use the public `https://` origin.

Change `MONGO_INITDB_ROOT_PASSWORD` before the first start. Use letters and numbers. The database volume keeps the user and password from that first start, so later changes to `.env` do not update MongoDB. If you also run the app from source, put the same user, password, and database name in `MONGODB_URI`.

```bash
docker compose up -d --build
```

Open the URL. The first visit creates the admin account. Further accounts are created by an admin or by invite. An admin can allow public registration under **Admin → Settings**.

The app listens on port 3000 inside the container. `BACKTICK_PORT` changes the published host port.

## Configuration

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public origin, such as `https://notes.example.com`. Invite links, OAuth, and MCP use it. |
| `SESSION_SECRET` | Signs session cookies. Keep this secret with your backups. |
| `MONGO_INITDB_ROOT_USERNAME` | Database user created on first start. Default `whackmd`. |
| `MONGO_INITDB_ROOT_PASSWORD` | Database password created on first start. Default `whackmd`. |
| `MONGO_INITDB_DATABASE` | Database name. Default `whackmd`. |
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

Back up three things together:

- the `mongodb_data` volume
- the `uploads` volume
- `SESSION_SECRET` (and `S3_SETTINGS_KEY` or `GITHUB_SETTINGS_KEY` if you set them)

`SESSION_SECRET` decrypts credentials saved in the admin UI. Restoring the database without the same secret leaves those saved credentials unreadable. Sessions also stop working until people sign in again.

```bash
docker compose exec mongodb mongodump \
  --username whackmd \
  --password whackmd \
  --authenticationDatabase admin \
  --archive > backtick.archive
```

Use the username and password from your `.env`. Plugin packages are files in the `plugins` volume; include that volume when you restore an instance that has plugins installed.

## Update

```bash
git pull
docker compose up -d --build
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
