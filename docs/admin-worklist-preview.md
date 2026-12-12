# Super Admin rollout

Production uses the existing classic Super Admin at `/admin/dashboard`.
Its **New worklist** link opens `?view=worklist`, with a link back to the
classic dashboard. A module-load failure also falls back to the classic UI.
Both screens still require the existing platform-admin role.

The new UI adds a read-only ride report to the existing protected analytics
endpoint. Existing approvals, company edits, Rescue switches and contact
tools remain. Follow-up dates are scoped to the signed-in admin on this
browser; no automatic send, charge, blocking or cross-device notes.

## Booking source labels

Apply `supabase/migration_admin_booking_attribution.sql` before release.
It creates a separate, service-only table. It changes no existing table,
trigger, policy or row. It has no foreign key that could lock booking writes.
RLS plus table privileges reject direct access by public and signed-in clients.

Only a successfully committed booking can queue a label, once per booking ID.
Drafts, failed submissions and repeat activation responses do not write.
An optional asynchronous write with a deadline never changes the booking
response. To turn off collection without changing the table, set
`TAXIO_BOOKING_ATTRIBUTION_DISABLED=1` for the deployment. Set
`TAXIO_ADMIN_EXCLUDED_COMPANIES` to any approved test IDs/slugs to omit
them in addition to the documented fixture/name markers.

Only a label is stored: Google Ads (tagged click ID present or Google paid
UTM), QR, or Shared link. Full referrers, click IDs, customer information and
addresses are not stored. Redirects that drop campaign tags, missing referrers,
untagged bookings and old bookings remain Unknown. These are campaign tags,
not validation of Google advertising spend. Do not equate rejected bookings
with a confirmed device alert miss.

## Rollout checklist

- Run repository tests, new attribution/worklist tests, and an admin browser
  check with fictional data, including the classic switch and logged-out gate.
- Keep the existing deployment serving until Vercel has a ready replacement.
- Verify the live classic and new admin views, the public demo booking page,
  and the protected API. Do not send live test rides or messages.
- If a regression appears, use the prior deployment or revert the code. Leave
  the unused additive table in place; no database rollback is needed.
