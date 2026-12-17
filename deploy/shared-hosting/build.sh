#!/usr/bin/env bash
# Builds the upload package for shared hosting ("Setup Node.js App"): dist/call-to-fix-hosting.zip
# Run from the repository root on Linux x64 with Node 22 and pnpm.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/deploy/shared-hosting/dist"
PKG="$OUT/package"
API_PORT="${API_PORT:-48731}"
rm -rf "$OUT" && mkdir -p "$PKG/ctf"
cd "$ROOT"

pnpm install --frozen-lockfile
pnpm --filter @ctf/api exec prisma generate
pnpm --filter @ctf/shared build 2>/dev/null || true
pnpm --filter @ctf/api build
API_INTERNAL_URL="http://127.0.0.1:$API_PORT" pnpm --filter @ctf/web build

# API: production dependencies only, flat node_modules.
# Hoisted layout: real folders, no symlinks (hosting file managers often drop symlinks when unzipping).
pnpm --filter @ctf/api deploy --prod --legacy --config.node-linker=hoisted "$PKG/ctf/api"
# The Prisma CLI and its tooling are not needed at runtime (scripts/migrate.ts applies migrations with pg).
( cd "$PKG/ctf/api/node_modules" && rm -rf .bin prisma typescript effect @electric-sql \
    @prisma/engines @prisma/engines-version @prisma/studio-core @prisma/dev @prisma/fetch-engine @prisma/get-platform @prisma/streams-local )
cp -r apps/api/dist "$PKG/ctf/api/"
cp -r apps/api/prisma "$PKG/ctf/api/"
rm -rf "$PKG/ctf/api/src" "$PKG/ctf/api/test" "$PKG/ctf/api/.env"

# Web: Next.js standalone server plus static files.
STANDALONE="apps/web/.next/standalone"
# pnpm's standalone output links packages through node_modules/.pnpm, and the
# hosting panel can't hold symlinks, so flatten it into one plain node_modules.
mkdir -p "$PKG/ctf/web-root/node_modules"
cp -r "$STANDALONE/apps" "$PKG/ctf/web-root/apps"
rm -rf "$PKG/ctf/web-root/apps/web/node_modules"
for entry in $(ls "$STANDALONE/node_modules/.pnpm" | sort -V -r); do
  nm="$STANDALONE/node_modules/.pnpm/$entry/node_modules"
  [ -d "$nm" ] || continue
  for pkg in "$nm"/* "$nm"/@*/*; do
    [ -d "$pkg" ] && [ ! -L "$pkg" ] || continue
    name="${pkg#"$nm"/}"
    dest="$PKG/ctf/web-root/node_modules/$name"
    [ -e "$dest" ] && continue   # newest version wins (sorted above)
    mkdir -p "$(dirname "$dest")"
    cp -rL "$pkg" "$dest"
  done
done
mkdir -p "$PKG/ctf/web-root/apps/web/.next"
cp -r apps/web/.next/static "$PKG/ctf/web-root/apps/web/.next/static"
cp -r apps/web/public "$PKG/ctf/web-root/apps/web/public"
mv "$PKG/ctf/web-root" "$PKG/ctf/web"

cp deploy/shared-hosting/start.cjs "$PKG/ctf/start.cjs"
cp deploy/shared-hosting/app.js "$PKG/app.js"
if find "$PKG" -type l | grep -q .; then echo "Package contains symlinks:"; find "$PKG" -type l | head; exit 1; fi
cd "$PKG" && zip -qry "$OUT/call-to-fix-hosting.zip" . && cd - >/dev/null
du -sh "$OUT/call-to-fix-hosting.zip"
