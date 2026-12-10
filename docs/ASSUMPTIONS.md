# Assumptions and configurable defaults

Non-critical decisions taken so development can continue. All are configurable in **Workshop → Settings** unless stated.

| # | Topic | Default | Where to change |
|---|---|---|---|
| A1 | Currency | MVR (Maldivian Rufiyaa), 2 decimals; USD enabled as secondary currency | Settings → Business |
| A2 | Tax | CALL TO FIX is GST-registered (confirmed 2026-12-09). One tax "GST" at 8%, applied to labour and parts, prices entered tax-exclusive. Add the tax registration number in Settings so it prints on invoices. | Settings → Tax |
| A3 | Time zone | Indian/Maldives (UTC+5) | Settings → Business |
| A4 | Working hours | Sat–Thu 08:30–17:00, Friday closed (confirmed 2026-12-09) | Settings → Working hours |
| A5 | Slot granularity | 30 minutes | Settings → Booking |
| A6 | On-site travel buffer | 30 minutes before and after on-site appointments; overridable per island | Settings → Booking |
| A7 | Max daily workload | 8 jobs per technician per day | Technician profile |
| A8 | Numbering | `SR-YYYY-00001`, `AP-`, `JC-`, `QT-`, `INV-`, `RCPT-`, `PO-`, `EQ-`, `CUS-`; counters reset yearly | Settings → Numbering |
| A9 | Login | Password login. OTP via SMS/WhatsApp is designed in but disabled until a provider is configured | Settings → Notifications |
| A10 | Default warranty | Repair labour 30 days, replaced parts 90 days | Settings → Warranty rules / per service |
| A11 | Quotation validity | 14 days | Settings → Quotations |
| A12 | Roles | Owner, Administrator, Manager, Receptionist, Technician, Accountant, Customer; permissions editable | Settings → Roles |
| A13 | Customer location | Atoll + Island list seeded for Malé area (Malé, Hulhumalé, Villimalé); more can be added | Settings → Locations |
| A14 | File uploads | Images (jpg, png, webp, heic) up to 10 MB, videos (mp4, mov) up to 50 MB; stored privately | `.env` |
| A15 | Payments | Cash, Bank transfer (BML/MIB), Card; online gateway not integrated in release 1 | Settings → Payment methods |
| A16 | Language | English UI; text kept in one place so Dhivehi can be added later | — |
| A17 | Collection without full payment | A job can be delivered with a balance outstanding; the balance shows on the invoice, dashboard and customer portal | Ask to change |
| A18 | What an invoice contains | Lines of the approved quotation, plus parts recorded on the job that were not on the quotation and are marked chargeable. Fixed-price services with no quotation start with the service price | Edit the draft before issuing |
| A19 | Payment terms | Invoices are due 7 days after issue | Settings → Defaults (`invoice.dueDays`) |
| A20 | Reminders | Sent daily at 08:00 Maldives time: maintenance due within the plan's lead time (default 7 days), warranties ending within 14 days | Maintenance → plans |
