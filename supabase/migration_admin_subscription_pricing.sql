BEGIN;

CREATE TABLE IF NOT EXISTS public.admin_subscription_pricing (
  id integer PRIMARY KEY CHECK (id = 1),
  basic_monthly_cents integer NOT NULL CHECK (basic_monthly_cents BETWEEN 0 AND 99999999)
);

INSERT INTO public.admin_subscription_pricing (id, basic_monthly_cents)
VALUES (1, 4999)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.admin_subscription_pricing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_subscription_pricing FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE (basic_monthly_cents) ON public.admin_subscription_pricing TO authenticated;

DROP POLICY IF EXISTS admin_subscription_pricing_read ON public.admin_subscription_pricing;
CREATE POLICY admin_subscription_pricing_read ON public.admin_subscription_pricing
  FOR SELECT TO authenticated USING (public.is_platform_admin());

DROP POLICY IF EXISTS admin_subscription_pricing_update ON public.admin_subscription_pricing;
CREATE POLICY admin_subscription_pricing_update ON public.admin_subscription_pricing
  FOR UPDATE TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

COMMIT;
