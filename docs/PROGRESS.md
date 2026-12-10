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
| 5 | Inventory: items, suppliers, low-stock alerts, stock adjustments with reasons, append-only stock ledger with running balance (stock can never go negative) | 2 API tests |
| 5 | Purchases: purchase orders, partial and full receiving into stock, cost price update, cancel | 1 API test + E2E |
| 5 | Parts on jobs: issue from stock or non-stock parts, link to the approved quotation line, return to stock, frozen once invoiced; parts picker on quotations and invoices | 1 API test + E2E |
| 5 | Invoices: built from the approved quotation plus extra chargeable parts, manual invoices, server-side totals and GST, INV numbering on issue, due dates, void with reason; customer view and print | 3 API tests + E2E |
| 5 | Payments, receipts and refunds: advance payments, overpayment blocked, RCPT receipts (printable), reversal instead of delete, refunds against receipts, balance and payment status recalculated from records | 2 API tests + E2E |
| 5 | Warranties: labour and parts warranties created on delivery, manual warranties, void, warranty-claim review (approve/reject) linked to the job | 2 API tests + E2E |
| 5 | Preventive maintenance: plans, schedules started/reset on delivery (date or km/hours), daily 08:00 reminders and warranty-expiry notices (sent once), customer view with one-tap booking | 1 API test + E2E |

## In progress
- Stage 6: email/WhatsApp dispatch, reports, PDF & Excel.

## Pending
- Stage 6: email/WhatsApp dispatch, reports, PDF & Excel.
- Stage 7: full test pass. Stage 8: deployment & guides.

## Known issues / notes
- Email and WhatsApp messages are queued (status PENDING) but not sent until Stage 6 dispatcher + credentials.
- In a fresh database, add technicians (Workshop → Technicians) before instant-booking slots appear.
- Inspection template editing is available through the API (`/inspection-templates`); its settings screen moves to Stage 6.
- Invoices and receipts print (or save as PDF) from the browser; generated PDF files come with Stage 6.
- Stock is moved by job parts, purchases and adjustments. Selling stock over the counter without a job is not in release 1 (use an adjustment with a reason).

## Test results (latest run)
- `packages/shared`: 10/10 passed
- `apps/api`: 48/48 passed (11 new Stage 5 tests)
- `apps/web` Playwright: customer booking (desktop + mobile) and full workshop workflow (request → confirmation → job card → inspection → quotation → customer approval → technician repair on phone) passed; Stage 5 billing flow (supplier → purchase order → receive → part on job → invoice → two payments with receipts → delivery → warranty and maintenance in workshop and customer portal) passed
