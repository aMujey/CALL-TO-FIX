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
| 4 | Workshop dashboard (live counts, today's schedule, workload, requests to review) | 1 API test |
| 4 | Customers (search, walk-in creation, duplicate check, profile with equipment/requests/jobs/invoices/messages) | 1 API test |
| 4 | Service request management: manual phone/walk-in requests, review, accept, reject with reason, cancel, assign, propose/confirm time, reschedule, no-show; booking calendar day/week/month by technician | 3 API tests incl. technician double-booking |
| 4 | Staff, roles & permissions editor, technicians (skills, workload limits, colours, time off) | 1 API test |
| 4 | Job cards (sections A–E with revision audit, controlled status transitions, assignment/acceptance, notes, photos, quality approval, handover) | 5 API tests |
| 4 | Inspections (configurable checklists per category, pass/fail, normal/abnormal, number, text, photos, required items) | 1 API test |
| 4 | Quotations (server-side totals and tax, send, versioned revisions, approve/reject/clarify by customer or recorded by staff, expiry, repair blocked until approved) | 2 API tests |
| 4 | Technician portal (mobile-first jobs, schedule, accept job, inspection, work updates) and customer repair tracking + quotation approval | E2E workflow |
| 4 | Settings: business & tax, working hours, holidays, booking/document defaults, per-service booking method, suspension, pricing | 1 API test |

## In progress
- Stage 5: inventory, invoices and payments.

## Pending
- Stage 5: inventory, purchases, invoices, payments, refunds, warranties, maintenance scheduler.
- Stage 6: email/WhatsApp dispatch, reports, PDF & Excel.
- Stage 7: full test pass. Stage 8: deployment & guides.

## Known issues / notes
- Email and WhatsApp messages are queued (status PENDING) but not sent until Stage 6 dispatcher + credentials.
- In a fresh database, add technicians (Workshop → Technicians) before instant-booking slots appear.
- Inspection template editing is available through the API (`/inspection-templates`); a settings screen for it comes in Stage 5.
- Parts on quotations are free-text until the inventory module (Stage 5) adds stock-linked parts.

## Test results (latest run)
- `packages/shared`: 10/10 passed
- `apps/api`: 37/37 passed
- `apps/web` Playwright: customer booking (desktop + mobile) and full workshop workflow (request → confirmation → job card → inspection → quotation → customer approval → technician repair on phone) passed
