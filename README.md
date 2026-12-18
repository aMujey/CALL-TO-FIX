# CALL TO FIX

Multi-service repair & maintenance management platform: public website, customer portal, workshop dashboard and technician portal.

- `apps/api` – NestJS REST API (`/api/v1`), MariaDB/MySQL via Prisma
- `apps/web` – Next.js web app (all four interfaces)
- `packages/shared` – validation schemas, status machines, money calculations shared by both
- `docs/` – architecture, assumptions, progress (more guides added per stage)

## Local development

```bash
pnpm install
pnpm --filter @ctf/shared build
cp apps/api/.env.example apps/api/.env      # set DATABASE_URL and JWT_SECRET
cd apps/api
npx prisma migrate deploy && npx prisma generate
pnpm build && pnpm seed
ADMIN_EMAIL=you@example.com pnpm create-admin   # prints a temporary password
pnpm start                                      # API on :4000
cd ../web && pnpm build && pnpm start           # web on :3000 (proxies /api/v1 to the API)
```

Tests: `pnpm --filter @ctf/shared test`, `pnpm --filter @ctf/api test` (needs a MariaDB test DB, see apps/api/test/global-setup.ts), `cd apps/web && npx playwright test` (needs both servers running).
