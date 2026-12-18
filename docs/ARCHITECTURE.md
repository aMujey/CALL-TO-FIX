# CALL TO FIX – Architecture & Stage 1 Analysis

Status: Stage 1 output (requirements analysis). Last updated 2026-12-09.

## 1. Recommended technology stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | One language for web, API and future React Native app; types shared end to end. Easiest skill set to hire for. |
| Backend | **NestJS 12** (Node.js 22, Express adapter) | Opinionated module structure (one module per business area), dependency injection, guards for auth/permissions, scheduler, mature and widely known. API-first: web and future mobile apps consume the same REST API, so no business logic is duplicated. |
| Database | **MariaDB 10.11 / MySQL 8** | Switched from PostgreSQL on 2026-12-18 so the app runs entirely on the owner's shared hosting (which offers only MariaDB and blocks outgoing connections from apps). Transactions, row locks (`SELECT ... FOR UPDATE`), CHECK constraints, JSON columns for custom fields. |
| ORM / migrations | **Prisma 7** | Typed queries, versioned SQL migrations (`prisma migrate`), never hand-edit production schema. Raw SQL is used for atomic stock updates, number sequences and row locks. |
| Validation | **Zod 4** schemas in `packages/shared` | The same schema validates the web form and the API request. Server-side validation is always authoritative. |
| Frontend | **Next.js 16** (App Router, React 19) | Server rendering for the public website (SEO, fast first load), client components for portals. |
| UI | Tailwind CSS 4 + own component library (`components/ui`), lucide icons | A small, consistent design system; not an admin template. |
| Data fetching | TanStack Query | Caching, loading/empty/error states, pagination. |
| Auth | Email/mobile + password (argon2id hashing). Short-lived JWT access token + rotating refresh token (stored hashed, revocable). Web: httpOnly, SameSite cookies. Mobile: same tokens as `Authorization: Bearer`. | Works for browsers and future mobile apps. OTP login is an optional add-on once an SMS/WhatsApp provider is configured. |
| Files | Storage driver interface: local disk (default) or any S3-compatible bucket (AWS S3, Cloudflare R2, DigitalOcean Spaces). Files are never public; they are streamed through an endpoint that checks permissions. | Secure uploads, cloud-ready. |
| Documents | PDFKit (job cards, quotations, invoices, receipts), ExcelJS (report export), `qrcode` (equipment QR). | Pure Node, no headless browser to host. |
| Notifications | Notification engine with templates + outbox table + scheduled dispatcher. Channels: in-app, email (SMTP via Nodemailer), WhatsApp (official **WhatsApp Business Cloud API** by Meta), push (interface ready, disabled). | Delivery status and timestamps stored per message. No unofficial WhatsApp automation. |
| Jobs | `@nestjs/schedule` cron (maintenance due, warranty expiry, notification dispatch). | No Redis needed for a single workshop; can move to a queue later. |
| Security | Helmet, CORS allow-list, rate limiting (`@nestjs/throttler`), Origin check for cookie-authenticated writes (CSRF), RBAC guard on every endpoint, row-level ownership checks, audit log. | Part 21. |
| Testing | Vitest (unit + API integration against a real MariaDB test DB), Supertest, Playwright (end-to-end + responsive viewports). | Part 25 Stage 7. |
| Deployment | Docker images + `docker-compose` (api, web, postgres, backups) on one VPS (e.g. Singapore region, ~US$12–25/month), or split managed services later. | Lowest cost for one workshop; scales out without code changes. |

## 2. System architecture

```mermaid
flowchart LR
  subgraph Clients
    PW[Public website]
    CP[Customer portal]
    WD[Workshop dashboard]
    TP[Technician portal - mobile first]
    MA[Future mobile apps]
  end
  subgraph Web["apps/web (Next.js)"]
    SSR[Server-rendered pages]
    SPA[Client portals]
  end
  PW --> SSR
  CP --> SPA
  WD --> SPA
  TP --> SPA
  SSR -->|REST /api/v1| API
  SPA -->|REST /api/v1| API
  MA -->|REST /api/v1 + Bearer| API
  subgraph API["apps/api (NestJS)"]
    AUTH[Auth & RBAC guards]
    MODS[Business modules]
    NOTIF[Notification engine]
    CRON[Scheduler]
    DOCS[PDF / Excel / QR]
  end
  API --> DB[(MariaDB)]
  API --> FS[(File storage: disk / S3)]
  NOTIF --> SMTP[Email SMTP]
  NOTIF --> WA[WhatsApp Cloud API]
```

* **One backend, one database**, four front-end interfaces in one Next.js app (separated by route groups and role guards).
* **Tenant-ready**: every business-owned table has `businessId`. The request context resolves the business from the logged-in user's membership; every query is scoped by it. One business (CALL TO FIX) is seeded. Tenant sign-up and subscriptions are *not built* (Part 4.2) but need no schema change.
* **Controlled status machines** live in `packages/shared` and are enforced by the API; every transition writes a `StatusHistory` row (who, when, from, to, note).
* **Money** is stored as integer minor units (laari, 1 MVR = 100) with an ISO currency code. All totals are calculated on the backend.
* **Time** is stored in UTC; displayed in the business time zone (`Indian/Maldives`, UTC+5, configurable).

## 3. Database structure (summary)

Full ERD and table list: [DATABASE.md](./DATABASE.md). The authoritative definition is `apps/api/prisma/schema.prisma` and its migrations.

Groups:
* **Tenant & identity**: Business, User, Role, Permission, RolePermission, UserRole, RefreshToken, PasswordReset.
* **Customers & equipment**: Customer, EquipmentCategory (with admin-defined field definitions), EquipmentType, Equipment (custom field values in JSONB), EquipmentPhoto/Attachment.
* **Catalogue & booking**: ServiceCategory, Service (booking method, duration, price, required skills), WorkingHours, Holiday, Technician, TechnicianSkill, TechnicianAvailability (time off), ServiceRequest, Appointment (exclusion constraint against overlap per technician).
* **Workshop**: JobCard, JobAssignment, InspectionTemplate, InspectionTemplateItem, InspectionResult, JobActivity, StatusHistory.
* **Commercial**: Quotation (+ versions), QuotationItem, InventoryItem, Supplier, Purchase, PurchaseItem, StockTransaction, Invoice, InvoiceItem, Payment, Refund, Warranty, WarrantyClaim, MaintenancePlan / MaintenanceSchedule.
* **Platform**: Notification, NotificationTemplate, CustomerFeedback, Attachment, AuditLog, Setting, NumberSequence.

## 4. Folder structure

```
call-to-fix/
├─ apps/
│  ├─ api/                     NestJS REST API
│  │  ├─ prisma/               schema.prisma, migrations/, seed.ts
│  │  ├─ src/
│  │  │  ├─ common/            guards, decorators, pipes, errors, pagination
│  │  │  ├─ core/              prisma, config, storage, audit, numbering
│  │  │  ├─ modules/
│  │  │  │  ├─ auth/  users/  roles/  business/  settings/
│  │  │  │  ├─ customers/  equipment/  catalogue/
│  │  │  │  ├─ booking/  service-requests/  appointments/
│  │  │  │  ├─ job-cards/  inspections/  technicians/  quotations/
│  │  │  │  ├─ inventory/  purchases/  invoices/  payments/
│  │  │  │  ├─ warranties/  maintenance/  notifications/
│  │  │  │  └─ reports/  documents/  dashboard/  files/
│  │  │  └─ main.ts
│  │  └─ test/                 integration + API tests
│  └─ web/                     Next.js app
│     └─ src/
│        ├─ app/
│        │  ├─ (public)/       home, services, about, contact, book
│        │  ├─ (auth)/         login, register, reset password
│        │  ├─ portal/         customer portal
│        │  ├─ workshop/       admin/manager/reception/accounts dashboard
│        │  └─ technician/     mobile-first technician portal
│        ├─ components/ui/     design system (Button, Card, Table, Modal, StatusBadge…)
│        ├─ components/        feature components
│        └─ lib/               api client, auth, formatting
├─ packages/shared/            zod schemas, enums, status machines, money helpers
├─ docs/                       architecture, database, workflows, API, guides, progress
├─ docker-compose.yml
└─ .env.example
```

## 5. Major modules

1. Auth & access control (registration, login, reset, sessions, RBAC, audit)
2. Business settings (branding, hours, holidays, currency, tax, numbering, payment methods)
3. Public website & service catalogue
4. Customers & customer portal
5. Equipment (dynamic category fields, photos, QR, history)
6. Booking engine (automatic slots + workshop-confirmed + request-only + emergency; suspension)
7. Service requests & appointment calendar
8. Job cards (receiving, diagnosis, execution, testing, QC, handover, PDF)
9. Configurable inspections
10. Technician portal
11. Quotations (versions, approval, PDF)
12. Inventory & purchasing
13. Invoices, payments, refunds, receipts
14. Warranties & claims
15. Preventive maintenance
16. Notifications (templates, in-app, email, WhatsApp)
17. Dashboard & reports (PDF/Excel)

## 6. Development stages

Follows Part 25 exactly. Each stage ends with tests passing and `docs/PROGRESS.md` updated.

| Stage | Scope |
|---|---|
| 1 | This analysis, ERD, workflows, roadmap |
| 2 | Monorepo, API skeleton, DB + migrations, auth + RBAC, env config, design system |
| 3 | Public website, registration, customer portal, equipment, catalogue, booking engine |
| 4 | Workshop dashboard, customers, service requests, calendar, job cards, technicians, inspections, quotations |
| 5 | Inventory, purchases, invoices, payments, warranties, maintenance |
| 6 | Notifications (email, WhatsApp framework), reports, PDF, Excel |
| 7 | Full test pass (unit, API, permissions, booking conflicts, finance, E2E, responsive) |
| 8 | Production config, backups, admin bootstrap, guides, deployment checklist |

## 7. Technical risks and mitigations

| Risk | Mitigation |
|---|---|
| Double booking under concurrent requests | Re-validate the slot inside a transaction that first locks the business row (`SELECT ... FOR UPDATE`, READ COMMITTED), so bookings are checked one at a time. Tested with parallel requests. |
| Data leaking between customers/technicians | Ownership checks in services (not only hidden buttons); automated permission tests per role. |
| Financial errors | Integer money, backend-only calculation, invoices never deleted (void + credit/refund records with audit). Unit tests for totals, discounts, tax, partial payments. |
| WhatsApp approval lead time | Meta Business verification and template approval can take days. The engine works with email/in-app first; WhatsApp switches on when credentials are added. |
| Email deliverability | Use a transactional provider (e.g. Brevo, Postmark, SES) with SPF/DKIM on the business domain. |
| Island addresses / no street addresses | Address = island/atoll + free text + optional map pin; on-site travel buffer configurable per island. |
| Scope size | Strict staged delivery; each module is tested before the next starts. |
| Future multi-tenancy retrofits | `businessId` on every tenant table from day one; unique constraints are per business. |
| Lost data | Daily automated `pg_dump` with retention + off-site copy; restore procedure documented and tested. |

## 8. Estimated complexity

Large. Roughly 45–55 database tables, ~200 API endpoints, ~90 screens. For a small team this is typically 4–6 months of work; here it is delivered in the stages above, with the booking engine, job card workflow and financial modules being the most complex parts.
