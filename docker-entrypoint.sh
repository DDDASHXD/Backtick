#!/bin/sh
set -eu

ensure_dir() {
  mkdir -p "$1"
  if [ "$(stat -c %U "$1")" != "nextjs" ]; then
    chown -R nextjs:nodejs "$1"
  fi
}

ensure_dir "${UPLOAD_DIR:-/data/uploads}"
ensure_dir /data/plugins

read_secret() {
  if [ -s "$1" ]; then
    tr -d '\n\r' < "$1"
  fi
}

if [ -z "${SESSION_SECRET:-}" ]; then
  SESSION_SECRET=$(read_secret /data/secrets/session_secret || true)
  export SESSION_SECRET
fi
if [ -z "${SESSION_SECRET:-}" ]; then
  echo "SESSION_SECRET is required. Set it, or mount the generated secrets volume at /data/secrets." >&2
  exit 1
fi

if [ -z "${MEILI_MASTER_KEY:-}" ]; then
  MEILI_MASTER_KEY=$(read_secret /run/search/key)
  export MEILI_MASTER_KEY
fi
: "${MEILI_MASTER_KEY:?Missing Meilisearch key}"
: "${MEILI_HOST:?Missing Meilisearch host}"

if [ -z "${MONGO_INITDB_ROOT_PASSWORD:-}" ]; then
  MONGO_INITDB_ROOT_PASSWORD=$(read_secret /data/secrets/mongo_password || true)
  export MONGO_INITDB_ROOT_PASSWORD
fi

if [ -n "${MONGO_HOST:-}" ]; then
  MONGODB_URI="$(
    node --input-type=module -e '
      const user = process.env.MONGO_INITDB_ROOT_USERNAME || "whackmd"
      const pass = process.env.MONGO_INITDB_ROOT_PASSWORD || "whackmd"
      const db = process.env.MONGO_INITDB_DATABASE || "whackmd"
      const host = process.env.MONGO_HOST
      const port = process.env.MONGO_PORT || "27017"
      const auth = `${encodeURIComponent(user)}:${encodeURIComponent(pass)}`
      process.stdout.write(`mongodb://${auth}@${host}:${port}/${db}?authSource=admin`)
    '
  )"
  export MONGODB_URI
fi

if [ -z "${MONGODB_URI:-}" ]; then
  echo "MONGODB_URI is required." >&2
  exit 1
fi

# pnpm keeps app dependencies in apps/web/node_modules, so resolve mongodb from there.
cd /app/apps/web

node --input-type=module -e '
  import { MongoClient } from "mongodb"
  const client = new MongoClient(process.env.MONGODB_URI)
  let last
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      await client.connect()
      await client.db().command({ ping: 1 })
      await client.close()
      process.exit(0)
    } catch (error) {
      last = error
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }
  console.error("MongoDB did not become ready.", last)
  process.exit(1)
'

# Next standalone listens privately; the gateway exposes :3000 and upgrades /_collab.
export NEXT_INTERNAL_URL="${NEXT_INTERNAL_URL:-http://127.0.0.1:3001}"
export COLLAB_INTERNAL_URL="${COLLAB_INTERNAL_URL:-http://127.0.0.1:1234}"
export COLLAB_PORT="${COLLAB_PORT:-1234}"
export COLLAB_HOSTNAME="${COLLAB_HOSTNAME:-127.0.0.1}"

run_as_app() {
  su --preserve-environment -s /bin/sh nextjs -c "$*"
}

run_as_app "./node_modules/.bin/tsx server/prepare.ts"
export BACKTICK_PREPARED=true
exec node server/supervisor.mjs
