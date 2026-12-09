#!/usr/bin/env bash
# Starts the API (internal port 4000) and the web app (public $PORT) in one Render service.
# Used only for the free test website; production uses separate services (Stage 8).
set -euo pipefail
export WEB_ORIGINS="${RENDER_EXTERNAL_URL:-http://localhost:${PORT:-3000}}"
export PUBLIC_WEB_URL="$WEB_ORIGINS"
export API_INTERNAL_URL="http://127.0.0.1:4000"
export NODE_ENV=production

cd apps/api
npx prisma migrate deploy
node dist/prisma/seed.js
node dist/scripts/demo-accounts.js
PORT=4000 node dist/src/main.js &
API_PID=$!
cd ../web
npx next start -p "${PORT:-3000}" &
WEB_PID=$!
# Stop the whole service if either process exits, so Render restarts it.
wait -n "$API_PID" "$WEB_PID"
exit 1
