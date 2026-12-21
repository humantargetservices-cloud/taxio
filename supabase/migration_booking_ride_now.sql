-- Existing drafts keep NULL and are interpreted using the original booking form's mode.
ALTER TABLE public.booking_requests ADD COLUMN IF NOT EXISTS ride_now boolean;
