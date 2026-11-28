#!/usr/bin/env bash
# Build a Linux x64 Next standalone bundle → dist/app.tar.gz
# Runs on a Mac (manual) or the GitHub runner (production.yaml); ship with deploy/ship.sh.
set -euo pipefail
OUT=dist/app; TMP="$(mktemp -d)"
rm -rf "$OUT" dist/app.tar.gz; mkdir -p "$OUT"

# Keep local env files out of the build (Next copies them into standalone).
for f in .env .env.production; do [[ -f $f ]] && mv "$f" "$TMP/$f"; done
trap 'for f in .env .env.production; do [[ -f $TMP/$f ]] && mv "$TMP/$f" "$f"; done; rm -rf "$TMP"' EXIT

pnpm install --frozen-lockfile
RESEND_API_KEY=re_build_placeholder \
BETTER_AUTH_SECRET=build-placeholder-not-used-at-runtime \
BETTER_AUTH_API_KEY=ba_build_placeholder \
BETTER_AUTH_URL=http://localhost:3000 \
  pnpm build
pnpm exec esbuild src/drizzle/scripts/migrate.ts --bundle --platform=node \
  --format=cjs --external:pg-native --log-level=warning --outfile="$OUT/migrate.cjs"

cp -a .next/standalone/. "$OUT/"
cp -a .next/static "$OUT/.next/static"
cp -a public "$OUT/public"
mkdir -p "$OUT/src/drizzle" && cp -a src/drizzle/migrations "$OUT/src/drizzle/"
cp deploy/db/app-role.sql "$OUT/"
rm -f "$OUT/.env" "$OUT/.env.production"   # belt and braces

# Linux sharp binaries (a Mac install only has darwin-arm64; harmless on Linux).
# Read the file by path: sharp's "exports" doesn't expose ./package.json.
SHARP_PKG=node_modules/sharp/package.json
SHARP_V=$(node -p "require('./$SHARP_PKG').version")
VIPS_V=$(node -p "require('./$SHARP_PKG').optionalDependencies['@img/sharp-libvips-linux-x64']")
for pkg in "@img/sharp-linux-x64@$SHARP_V" "@img/sharp-libvips-linux-x64@$VIPS_V"; do
  dir="$OUT/node_modules/${pkg%@*}"; mkdir -p "$dir"
  tgz=$(cd "$TMP" && npm pack "$pkg" --silent)
  tar -xzf "$TMP/$tgz" -C "$dir" --strip-components=1
done

# macOS tar: no xattrs, file flags or metadata (Linux tar warns about their headers).
TAR_FLAGS=()
[[ "$(uname)" == Darwin ]] && TAR_FLAGS=(--no-xattrs --no-fflags --no-mac-metadata)
COPYFILE_DISABLE=1 tar ${TAR_FLAGS[@]+"${TAR_FLAGS[@]}"} -czf dist/app.tar.gz -C "$OUT" .
ls -lh dist/app.tar.gz