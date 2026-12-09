# Development progress

Last updated: 2026-12-09

## Completed (tested)
| Stage | Module | Tests |
|---|---|---|
| 1 | Architecture, database design, assumptions (`ARCHITECTURE.md`, `ASSUMPTIONS.md`) | — |
| 2 | Monorepo, shared domain package (status machines, money maths, validation) | 10 unit tests |
| 2 | Database schema (≈55 tables) + migrations incl. booking exclusion constraint and money/stock check constraints | via API tests |
| 2 | Auth: register, login (email or mobile), lockout, refresh-token rotation with reuse detection, password reset, change password, cookie + bearer (mobile) modes, CSRF origin check, RBAC guard, audit log | 9 API tests |
| 2 | Design system (`apps/web/src/components/ui`) | build |
| 3 | Public website: home, services, category pages, about, contact form, booking gate, SEO metadata | E2E |
| 3 | Customer portal: dashboard, equipment (dynamic category fields, photos, QR), equipment profile & history, request service wizard, instant slot booking, bookings list/detail, accept/decline proposed time, cancel, profile, notifications | 15 API tests + E2E desktop & mobile |
| 3 | Booking engine: working hours, holidays, technician skills/time off, duration, travel buffers, daily workload, lead time, suspension; race-safe reservation | 6 API tests incl. concurrent double-booking |

## In progress
- Stage 4: workshop dashboard and operations.

## Pending
- Stage 4: staff request management, calendar, job cards, technician portal, inspections, quotations.
- Stage 5: inventory, purchases, invoices, payments, refunds, warranties, maintenance scheduler.
- Stage 6: email/WhatsApp dispatch, reports, PDF & Excel.
- Stage 7: full test pass. Stage 8: deployment & guides.

## Known issues / notes
- Email and WhatsApp messages are queued (status PENDING) but not sent until Stage 6 dispatcher + credentials.
- Technicians are created in Stage 4 (staff UI). Until then no instant-booking slots exist in a fresh database.

## Test results (latest run)
- `packages/shared`: 10/10 passed
- `apps/api`: 24/24 passed
- `apps/web` Playwright: 4/4 passed (desktop + mobile)
