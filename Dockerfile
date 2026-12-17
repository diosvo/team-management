# syntax=docker/dockerfile:1
# Container image of the app (production runs the scripts/bundle.sh bundle on
# the host; this is the same build, for running it anywhere Docker is).
# • Runs the Next.js standalone server.
# • Includes migrate.cjs: docker run --rm --env-file .env <image> node migrate.cjs
#
# Build: docker build -t team-portal .

ARG NODE_VERSION=26
# Same major as CI (.github/actions/setup).
ARG PNPM_VERSION=12

# ---- 🧱 Base ----
FROM node:${NODE_VERSION}-trixie-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
# pnpm: Node 25+ no longer bundles Corepack.
# git: required for fumadocs-mdx page dates.
# Cached here to avoid reinstalling when the lockfile changes.
ARG PNPM_VERSION
RUN npm install --global pnpm@${PNPM_VERSION} \
    && apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ---- 📦 Dependencies (cached until the lockfile changes) ----
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Local link: dependency (ts-plugin-intl-definition).
COPY tools ./tools
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ---- 🔨 Build ----
FROM deps AS builder
COPY . .
# Build-only placeholders for page collection:
# • Resend API key
# • Better Auth secret, API key and base URL
# Then bundle migrations for runtime use; pg-native is optional.
RUN RESEND_API_KEY=re_build_placeholder \
    BETTER_AUTH_SECRET=build-placeholder-not-used-at-runtime \
    BETTER_AUTH_API_KEY=ba_build_placeholder \
    BETTER_AUTH_URL=http://localhost:3000 \
    pnpm build \
    && pnpm exec esbuild src/drizzle/scripts/migrate.ts --bundle --platform=node \
    --format=cjs --external:pg-native --log-level=warning --outfile=migrate.cjs

# ---- 🚀 Runtime ----
FROM node:${NODE_VERSION}-trixie-slim AS runner
# Chromium renders the analytics PDFs; DejaVu covers Vietnamese glyphs.
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium fonts-dejavu-core ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    CHROMIUM_PATH=/usr/bin/chromium \
    UPLOAD_DIR=/data/uploads

WORKDIR /app
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder /app/migrate.cjs ./
COPY --from=builder /app/src/drizzle/migrations ./src/drizzle/migrations

# Owned by node so a fresh named volume inherits writable permissions.
RUN mkdir -p /data/uploads && chown node:node /data/uploads

USER node
EXPOSE 3000
CMD ["node", "server.js"]
