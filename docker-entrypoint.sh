#!/bin/sh
set -e

upload_dir="${UPLOAD_DIR:-/data/uploads}"
mkdir -p "$upload_dir"
chown nextjs:nodejs "$upload_dir"

mkdir -p /data/plugins
chown nextjs:nodejs /data/plugins
cd /app

# Next standalone listens privately; the gateway exposes :3000 and upgrades /_collab.
export NEXT_INTERNAL_URL="${NEXT_INTERNAL_URL:-http://127.0.0.1:3001}"
export COLLAB_INTERNAL_URL="${COLLAB_INTERNAL_URL:-http://127.0.0.1:1234}"
export COLLAB_PORT="${COLLAB_PORT:-1234}"
export COLLAB_HOSTNAME="${COLLAB_HOSTNAME:-127.0.0.1}"

# Run as nextjs for the app processes.
run_as_app() {
  su -s /bin/sh nextjs -c "$*"
}

run_as_app "PORT=3001 HOSTNAME=127.0.0.1 node server.js" &
run_as_app "./node_modules/.bin/tsx server/collab-listen.ts" &
exec su -s /bin/sh nextjs -c "exec ./node_modules/.bin/tsx server/gateway.ts"
