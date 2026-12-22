# 🛠️ Development guide

Repo conventions. For the system design, see [Architecture](content/docs/architecture/index.mdx) (`/docs/architecture`).

## 🧩 UI with server actions

Reference: the player performance page, [`src/app/(protected)/performance/[id]`](<src/app/(protected)/performance/[id]/page.tsx>) with [`actions/player-performance.ts`](src/actions/player-performance.ts).

```mermaid
sequenceDiagram
  autonumber
  participant URL as URL (nuqs)
  participant Page as [id]/page.tsx (Server)
  participant Section as Sections.tsx (async Server)
  participant UI as _components (Client)
  participant Action as actions/player-performance.ts
  participant DB as src/db/*

  Page->>Page: await params, loadPerformanceFilters, verifySession (no DB)
  Page-->>UI: shell + <Suspense fallback={Skeleton}> per section
  Page->>Section: <HeaderSection>, <BodySection> (only the open tab)
  Section->>Action: getPlayerTesting(id, range)
  Action->>Action: withResource('performance')(['view'])
  Action->>Action: resolveTarget → forbidden() / notFound(), React cache()
  Action->>DB: read(player_id, team_id, ...)
  DB-->>Section: rows
  Section-->>UI: streams <TestingOverview data={...} />
  UI->>URL: filter / tab change (shallow: false)
  URL->>Page: server re-render with new searchParams
```

| Layer     | Location                  | Rules                                                                                                                                   |
| --------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Page      | `app/**/page.tsx`         | Server shell; reads params/filters/session only, wraps each data section in `Suspense` + skeleton; `loading.tsx` beside it              |
| Component | `app/**/_components/`     | `'use client'`; forms via `react-hook-form` + schema from `src/schemas/`; feedback via `toaster`                                        |
| Action    | `src/actions/<entity>.ts` | `'use server'`; reads wrap `withAuth`, writes wrap `withResource(resource)(actions, fn)`; return `ResponseFactory`; call `revalidate.*` |
| Data      | `src/db/<entity>.ts`      | Drizzle queries only; no auth, no i18n                                                                                                  |

- `team_id` always comes from the session; ids from the URL are checked against it.
- Writes are audited ([`lib/audit.ts`](src/lib/audit.ts)): wrap the db call in `audited(user, { resource, table, column, id, values }, write)`, or call `recordAudit` for bulk and custom actions. Cron routes and webhooks call `recordSystemAudit`. Account removal and role changes require a `reason`; attendance rows keep the team rule version (`rule_version`). Denied and rate-limited writes are recorded by `withResource`. Rows are kept 1 year (`/api/audit-logs/retention`); sign-in events stay in the Better Auth dashboard.
- Map DB errors with `getDbErrorMessage` (constraint names for friendly messages).
- Tests sit next to each file (`*.test.ts(x)`).

## 🏷️ Naming

| What                   | Pattern                                                                                                                                                    | Example                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Entity, table, schema  | Singular, PascalCase                                                                                                                                       | `TestType`, `TestTypeTable`, `UpsertTestTypeSchema`                       |
| File                   | kebab-case; component `.tsx` files PascalCase                                                                                                              | `actions/test-type.ts`, `use-saved-registrations.ts`, `TestTypeTable.tsx` |
| Action (`src/actions`) | CRUD: `get*`, `upsert*`, `remove*`, `create*`, `update*`; workflows: `submit`, `save`, `send`, `toggle`, `run`, `upload`, `set`, `publish`; checks: `can*` | `getTestTypes`, `upsertTestType`, `removeTestType`, `submitFeedback`      |
| Data (`src/db`)        | `select*`, `insert*`, `update*`, `delete*`, `upsert*` (multi-row transaction), `count*`, `is*`                                                             | `selectTestTypes`, `insertTestType`, `isCaptain`                          |
| Component              | Singular entity/feature + descriptor; forms start with the action verb                                                                                     | `TestTypeTable`, `AssetFilters`, `RosterHeader`, `UpsertTestType`         |
| Route                  | Plural for collections, feature name otherwise                                                                                                             | `/leagues`, `/test-types`; `/attendance`, `/registration`                 |

- Actions and data functions never share a name, so imports need no `as` alias.
- `upsert*` takes an empty id for create; `remove*` is the user-facing delete.
- Enforced by `pnpm lint` via the local plugin [`eslint-rules/naming.mjs`](eslint-rules/naming.mjs): `naming/action-name`, `naming/db-name`, `naming/file-case`, `naming/no-db-alias`. Add a verb there (and here) before using a new one.

Enum suffixes (`src/utils/enum.ts`, lowercase values): `Status` = one-way lifecycle, `State` = any direction, `Condition` = quality, `Type` = stored category (`DocumentType`), `Kind` = shape derived at runtime, never stored (`DriveKind`, `MediaKind`). Compare against the enum, not string literals.

## 🗄️ Database

```bash
brew services start postgresql@18
pnpm db:generate --name <change>
pnpm db:migrate
```

- Relations: `fields`/`references` on the side that owns the FK; omit them on the other side.
- `cached()` ([src/lib/data-cache.ts](src/lib/data-cache.ts)) only for rarely edited, low-param data; every write calls its `revalidate.*`, which runs `updateTag()`. Today: locations, opponents, the team rule.
  - Don't cache what depends on today's date or on other tables (leagues), or anything per user.
  - Edits made outside the app (SQL, scripts) may stay hidden for 5 minutes, then for one more view.
  - `cacheComponents` stays off: it changes how every page renders (see #165).

## 🚀 Deployment (VPS, saigon-rovers.com)

```mermaid
flowchart LR
  Build["scripts/bundle.sh<br/>(GitHub runner or Mac)"] -- "dist/app.tar.gz" --> Ship["deploy/ship.sh<br/>rsync + release.sh"]
  Ship --> Rel["~/team-portal/releases/&lt;ts&gt;<br/>current →"]
  subgraph VPS["Debian VPS"]
    Caddy["Caddy :443"] --> App["team-portal.service<br/>Node 26 :3000"] --> DB[("Postgres 18<br/>Docker :5432")]
    Cron["/etc/cron.d/team-portal"] --> Caddy
  end
  Rel --> App
```

- **Build:** [scripts/bundle.sh](scripts/bundle.sh) → `dist/app.tar.gz` (Next.js standalone + `migrate.cjs` + migrations + Linux `sharp`). The VPS never builds or sees the source.
- **Ship:** [deploy/ship.sh](deploy/ship.sh) rsyncs it and streams [release.sh](deploy/release.sh): migrate as the owner, re-grant the app role ([app-role.sql](deploy/db/app-role.sql)), flip `~/team-portal/current`, restart, wait for `/login`, keep 3 releases.
- **CI:** push to `main` or a manual run of [production.yaml](.github/workflows/production.yaml) (secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`). Manual: `bash scripts/bundle.sh && bash deploy/ship.sh`.
- **Host config:** [deploy/](deploy/) (Caddyfile, systemd unit, crontab, `cron.sh`), pushed with the root `.env.production` by `bash deploy/sync.sh`. The app restarts only when the env changed.
- **Secrets:** the gitignored root `.env.production` is the only copy off the VPS (`~/team-portal/shared/.env`).
- **Security:** sign-in is geo-blocked (VN) and rate-checked by Sentinel ([src/lib/auth.ts](src/lib/auth.ts)); Better Auth limits sign-in and password links per IP ([src/lib/rate-limit.ts](src/lib/rate-limit.ts)).
- **Scanners:** fail2ban ([deploy/fail2ban](deploy/fail2ban/jail.d/team-portal.local), pushed by `sync.sh`) bans an IP from the web ports for a day after 5 probes (`/.env`, `*.php`, `/wp-*`…) in 10 minutes.
- **Cron (UTC):** 01:00 report schedules, 02:00 retention, 19:30 `pg_dump` to `~/team-portal/backups`.
- **Logs:** `journalctl -u team-portal -f`; traffic (GoAccess) and CPU/RAM/disk: [traffic-report.sh](deploy/scripts/traffic-report.sh), e.g. `ssh -t portal-prod 'bash ~/team-portal/traffic-report.sh 1h live'`, or `resources`.
- **Container:** [Dockerfile](Dockerfile) builds the same app on Node 26 + pnpm 12, for running it outside the VPS.

**New VPS**

1. `ssh root@<host> 'timedatectl set-timezone Etc/UTC'`.
2. Install Node 26 (NodeSource → `/usr/bin/node`), `chromium fonts-dejavu-core`, Caddy (apt), `cron`, `rsync`, `goaccess`, Docker. aaPanel without nginx/Apache/PostgreSQL (`sync.sh` installs fail2ban; aaPanel only manages it). ufw: 22, 80, 443, aaPanel port.
3. `mkdir -p ~/team-portal/{releases,shared/uploads,backups}`, then `bash deploy/sync.sh` from the Mac.
4. `docker run -d --name db --restart unless-stopped --env-file ~/team-portal/shared/.env -p 127.0.0.1:5432:5432 -v pgdata18:/var/lib/postgresql postgres:18-alpine`
5. DNS `A` (+ `www`) → VPS IP; Resend DKIM/SPF; webhook `https://saigon-rovers.com/api/webhooks/resend`; Google OAuth redirect `/google-callback`.
6. GitHub → Environments → `production` secrets, then deploy.

## 📌 Others

- Avatars stay on Chakra `Avatar.Image` (private blobs → base64, `next/image` gains nothing); use `next/image` for static assets.
- Badges: `surface` + `getColor()` for semantic status, `outline` for neutral labels, `surface` + fixed color for UI accents.
- Chakra snippets: [compositions/ui](https://github.com/chakra-ui/chakra-ui/tree/main/apps/compositions/src/ui).
