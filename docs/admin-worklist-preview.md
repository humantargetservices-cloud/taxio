# Super Admin worklist preview

The four-menu UI changes the protected admin dashboard and adds a read-only ride
report to the existing platform-admin analytics endpoint. It leaves passenger
pages, booking creation and attribution, company alerts, Rescue workflows,
PWA, Android, current company mutations, and database schema unchanged.

## Before merging or releasing
- Confirm the preview belongs to the staging project and accesses the staging
  database. Existing Main installation must not be used for test mutations.
- Check authenticated access, account switching, ride report failure, requests,
  company tools, Rescue settings, Website Analytics, plans and message draft.
- Compare a known completed direct ride and completed Rescue handoff to existing
  records. Confirm explicit reviewer/fixtures are excluded before interpreting
  review queues; the optional server setting TAXIO_ADMIN_EXCLUDED_COMPANIES
  accepts approved exclusions by company ID or slug.
- Verify protected Admin rejects unauthenticated access and the booking demo
  and public/driver routes still load. Do not send live messages or trips.
- Record last known-good deployment and use versioned rollback if needed.

## Information the UI intentionally does not infer
- The live booking records do not supply historical per-booking attribution or
  device-confirmed alert delivery. Counts for these are unknown, not zero.
- Subscriptions are existing plan settings/estimates, not verified paid status.
  Follow-up can be reviewed at three verified completions; no invoice, charge,
  message or alert is triggered automatically. No payment ledger is introduced.
- Follow-up and contact dates are scoped to the signed-in admin in this browser.
  There is no cross-device follow-up history or messaging automation.
