# Saigon Rovers Basketball Club Management

![Uptime SLA](https://badge.uptimerobot.com/sla/42ccd19c90e9f13a83dd055df9cb129f.svg?theme=light)

A private web portal for a basketball club: roster, training, attendance, matches, performance testing, and assets, all behind role-based access.

See the [architecture docs](content/docs/project/architecture.mdx) for the system design and [DEVELOPMENT.md](DEVELOPMENT.md) for conventions and deployment.

## 🧑‍💻 Technology stack

| Area             | Built with                                                                                                                                                                                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🚀 Framework     | [Next.js 16](https://nextjs.org/), [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Node.js 26](https://nodejs.org/), [pnpm](https://pnpm.io/)                                                                                                     |
| 🗄️ Backend       | [PostgreSQL 18](https://www.postgresql.org/), [Drizzle](https://orm.drizzle.team/), [Better Auth](https://www.better-auth.com), [Resend](https://resend.com/) (emails), [Sharp](https://sharp.pixelplumbing.com/) (images)                                                        |
| 💃 UI            | [Chakra UI](https://chakra-ui.com/), [Recharts](https://recharts.org/), [Tiptap](https://tiptap.dev/) (rich text), [Lucide](https://lucide.dev/) (icons)                                                                                                                          |
| 🔄 Forms & state | [React Hook Form](https://react-hook-form.com/), [zod](https://zod.dev/), [nuqs](https://github.com/47ng/nuqs) (URL filters), [SWR](https://swr.vercel.app/) (data fetching)                                                                                                      |
| 🌎 Languages     | [next-intl](https://next-intl.dev/) (English and Vietnamese)                                                                                                                                                                                                                      |
| 📄 Exports       | [pdf-lib](https://pdf-lib.js.org/) and [Puppeteer](https://pptr.dev/) (PDF), [ExcelJS](https://github.com/exceljs/exceljs), [Google Drive API](https://developers.google.com/workspace/drive)                                                                                     |
| 🧰 Utilities     | [date-fns](https://date-fns.org/), [es-toolkit](https://es-toolkit.dev/)                                                                                                                                                                                                          |
| 📚 Docs site     | [Fumadocs](https://fumadocs.dev/), [Mermaid](https://mermaid.js.org/), [Tailwind CSS](https://tailwindcss.com/)                                                                                                                                                                   |
| 🧪 Quality       | [Vitest](https://vitest.dev/), [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/), [jest-axe](https://github.com/nickcolley/jest-axe), [Playwright](https://playwright.dev/), [ESLint](https://eslint.org/), [Prettier](https://prettier.io/) |
| 🚢 Deployment    | Debian VPS with [Caddy](https://caddyserver.com/), [GitHub Actions](https://github.com/features/actions), [UptimeRobot](https://uptimerobot.com/), [GoAccess](https://goaccess.io/) (traffic)                                                                                     |

## ✨ How to start

```bash
pnpm install
pnpm dev       # app at http://localhost:3000
pnpm analyze   # bundle report at http://localhost:4000
```

## 🧪 Testing

```bash
pnpm test      # unit and integration tests
pnpm test:ui   # the same, with coverage in the Vitest UI
pnpm e2e       # end-to-end tests
pnpm e2e:ui    # the same, in the Playwright UI
```

Before running the end-to-end tests, set `TEST_DATABASE_URL` in `.env` to a separate, empty database: every run wipes and reseeds it.
