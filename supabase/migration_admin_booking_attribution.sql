-- Additive, service-only attribution side table; does not lock or change
-- booking_requests, company tables, triggers, dispatch or permissions.
BEGIN;
SET LOCAL lock_timeout = '750ms';
SET LOCAL statement_timeout = '5s';

CREATE TABLE public.admin_booking_attribution (
  booking_id uuid PRIMARY KEY,
  source text NOT NULL CHECK (source IN ('google_ads', 'qr', 'share')),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_booking_attribution ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_booking_attribution FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.admin_booking_attribution TO service_role;
COMMENT ON TABLE public.admin_booking_attribution IS
  'Service-only campaign label attached once to a successfully submitted booking. No referrer, click ID, customer or trip details. Separate from booking writes.';
COMMIT;
