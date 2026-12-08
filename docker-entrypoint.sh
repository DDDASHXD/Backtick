#!/bin/sh
set -e

upload_dir="${UPLOAD_DIR:-/data/uploads}"
mkdir -p "$upload_dir"
chown nextjs:nodejs "$upload_dir"

cd /app
exec su -s /bin/sh nextjs -c "exec node server.js"
