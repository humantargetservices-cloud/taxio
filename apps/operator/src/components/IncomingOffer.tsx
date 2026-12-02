import React from 'react'
import { FullScreenRequest } from './FullScreenRequest'
import { usePrefs } from '../prefs'
import { fareLabel, isRideNow, pickupWhen } from '../utils/driverDesk'

type Offer = {
  pickup_address?: string | null
  dropoff_address?: string | null
  estimated_price_eur?: number | null
  price_currency?: string | null
  decision_deadline_at?: string | null
  ride_datetime?: string | null
}

export function IncomingOffer({
  offer,
  now,
  busy,
  actionsEnabled,
  error,
  onAccept,
  onDecline,
}: {
  offer: Offer | null
  now: number
  busy: boolean
  actionsEnabled: boolean
  error?: string
  onAccept: () => void
  onDecline?: () => void
}) {
  const { t } = usePrefs()
  const fare = offer?.estimated_price_eur
  const scheduled = offer?.ride_datetime && !isRideNow({ ride_datetime: offer.ride_datetime }, now)
    ? pickupWhen(offer.ride_datetime, now)
    : null
  return (
    <FullScreenRequest
      visible={!!offer}
      kind={t.newBooking}
      pickup={offer?.pickup_address}
      dropoff={offer?.dropoff_address}
      whenText={scheduled}
      fareText={fare == null ? t.unavailable : fareLabel(Number(fare), offer?.price_currency)}
      deadline={offer?.decision_deadline_at}
      now={now}
      busy={busy}
      error={error}
      actionsEnabled={actionsEnabled}
      onAccept={onAccept}
      onDecline={onDecline}
    />
  )
}
