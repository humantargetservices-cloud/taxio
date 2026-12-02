import React, { useEffect, useRef, useState } from 'react'
import * as Notifications from 'expo-notifications'
import { Alert, AppState, BackHandler, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { operatorDb, readClaimedRescues, readCompanyBookings, readCompanyRescueOffers, readWonRescueBookingIds, setCompanyAvailability, type ClaimedRescue, type CompanyBooking, type RescueOffer } from '../backend'
import { ActiveTrip } from '../components/ActiveTrip'
import { CompanyHeader } from '../components/CompanyHeader'
import { FullScreenRequest } from '../components/FullScreenRequest'
import { HomeDashboard } from '../components/HomeDashboard'
import { IncomingOffer } from '../components/IncomingOffer'
import { OfferSound } from '../components/OfferSound'
import { QrSheet } from '../components/QrSheet'
import { SettingsScreen } from '../components/SettingsScreen'
import { TabBar, type DriverTab } from '../components/TabBar'
import { navigationUrl } from '../utils/navigation'
import { useOfferSync } from '../hooks/useOfferSync'
import { dismissOfferNotifications } from '../pushRegistration'
import { mobileActionsEnabled, sendOperatorAction } from '../operatorActions'
import { usePrefs } from '../prefs'
import { isActionableOffer, isActionableRescue, classifyBooking, isRideNow, isUnderway, navigationTarget, pickupProgress, routeOpenedAlert, secondsRemaining, alertPresentation, visibleAcceptedRescues } from '../utils/bookingState'
import { companyBookingLinks } from '../utils/environment'
import {
  availabilityFromControls,
  controlsFromAvailability,
  currentTrip,
  earningsBetween,
  euro,
  fareLabel,
  localDateKey,
  localDayBounds,
  pickupWhen,
  rescueFareLabel,
  shortPlace,
  sortActiveTrips,
  type ProgressAction,
} from '../utils/driverDesk'

export type DriverBooking = CompanyBooking

export function Workspace({
  companyName,
  logoUrl,
  slug,
  slogan,
  vatNumber,
  phone,
  demo,
  companyId,
  initialAvailability,
  initialBookings,
  initialRescue,
  pushStatus,
  pushPermission,
  lastAlertTest,
  onTestAlert,
  testAlertBusy,
  onSignOut,
}: {
  companyName: string
  logoUrl?: string | null
  slug?: string | null
  slogan?: string | null
  vatNumber?: string | null
  phone?: string | null
  demo: boolean
  companyId: string
  initialAvailability?: string | null
  initialBookings: DriverBooking[]
  initialRescue: RescueOffer[]
  pushStatus?: string
  pushPermission?: string
  lastAlertTest?: string
  onTestAlert?: () => void
  testAlertBusy?: boolean
  onSignOut: () => void
}) {
  const [tab, setTab] = useState<DriverTab>('home')
  const [bookings, setBookings] = useState<DriverBooking[]>(initialBookings)
  const [rescueOffers, setRescueOffers] = useState<RescueOffer[]>(initialRescue)
  const [incoming, setIncoming] = useState<DriverBooking | null>(null)
  const [incomingRescue, setIncomingRescue] = useState<RescueOffer | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedRescueId, setSelectedRescueId] = useState<string | null>(null)
  const [rescueDetail, setRescueDetail] = useState<{ id: string; status: string | null; name: string | null; phone: string | null; pickup: string | null; dropoff: string | null } | null>(null)
  const [now, setNow] = useState(Date.now())
  const [syncError, setSyncError] = useState('')
  const [offerError, setOfferError] = useState('')
  const [busy, setBusy] = useState(false)
  const [availability, setAvailability] = useState(initialAvailability || 'available')
  const [historyPage, setHistoryPage] = useState(1)
  const [historyDate, setHistoryDate] = useState(localDateKey(Date.now()))
  const [driverName, setDriverName] = useState('')
  const [rescuedIds, setRescuedIds] = useState<string[] | null>(null)
  const [claimedRescues, setClaimedRescues] = useState<ClaimedRescue[]>([])
  const [claimedRescueError, setClaimedRescueError] = useState('')
  const [panel, setPanel] = useState<'' | 'qr' | 'share' | 'contact' | 'eta' | 'prefs'>('')
  const [notice, setNotice] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [onboard, setOnboard] = useState<Record<string, true>>({})
  const [etaById, setEtaById] = useState<Record<string, number>>({})
  const [etaDraft, setEtaDraft] = useState('8')
  const [averageWindow, setAverageWindow] = useState<7 | 30>(7)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [openHistory, setOpenHistory] = useState<Record<string, boolean>>({})
  const [appActive, setAppActive] = useState(AppState.currentState === 'active')
  const bookingsRef = useRef(bookings)
  const rescueRef = useRef(rescueOffers)
  const seenRescue = useRef<Set<string> | null>(null)
  bookingsRef.current = bookings
  rescueRef.current = rescueOffers
  const actions = mobileActionsEnabled() && !demo
  const { colors, t } = usePrefs()
  const insets = useSafeAreaInsets()
  const handledAlert = useRef<string | null>(null)

  useEffect(() => {
    if (demo) { setDriverName('Preview driver'); return }
    void operatorDb?.auth.getUser().then(({ data }) => {
      const user = data.user
      const meta = user?.user_metadata as { full_name?: string; name?: string } | undefined
      const name = String(meta?.full_name || meta?.name || user?.email || '')
      if (name) setDriverName(name.includes('@') ? name.split('@')[0] : name)
    })
  }, [demo])

  useEffect(() => {
    if (demo) { setRescuedIds([]); setClaimedRescues([]); return }
    void readWonRescueBookingIds(companyId).then(setRescuedIds).catch(() => setRescuedIds(null))
    void readClaimedRescues(companyId).then(rows => { setClaimedRescues(rows); setClaimedRescueError('') }).catch(() => setClaimedRescueError('Claimed Rescue status could not be refreshed.'))
  }, [companyId, demo, bookings])

  const openAlertRef = useRef<(data: Record<string, unknown>) => void>(() => {})
  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data || {}
      if (alertPresentation(String(data.event_type || '')) === 'test') {
        setNotice('Test alert. No trip was created.')
        return
      }
      void openAlertRef.current(data)
    })
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const id = response.notification.request.identifier
      if (handledAlert.current === id) return
      handledAlert.current = id
      const data = response.notification.request.content.data || {}
      if (alertPresentation(String(data.event_type || '')) === 'test') {
        setNotice('Test alert. No trip was created.')
        return
      }
      void openAlertRef.current(data)
    })
    void Notifications.getLastNotificationResponseAsync().then(response => {
      if (!response) return
      const id = response.notification.request.identifier
      if (handledAlert.current === id) return
      handledAlert.current = id
      const data = response.notification.request.content.data || {}
      if (alertPresentation(String(data.event_type || '')) === 'test') return
      void openAlertRef.current(data)
    }).catch(() => {})
    return () => { received.remove(); sub.remove() }
  }, [])

  async function openAlert(data: Record<string, unknown>) {
    const kind = String(data.event_type || '')
    const bookingId = String(data.booking_id || '')
    const rescueId = String(data.rescue_request_id || data.rescue_opportunity_id || '')
    let rows = bookingsRef.current
    let rescueRows = rescueRef.current
    if (!demo) {
      try {
        rows = await readCompanyBookings(companyId)
        setBookings(rows)
        try {
          rescueRows = await readCompanyRescueOffers(companyId)
          setRescueOffers(rescueRows)
        } catch { /* rescue may be unavailable */ }
      } catch {
        setNotice('Could not refresh this alert. Check the connection before acting on it.')
        return
      }
    }
    const booking = rows.find(row => row.id === bookingId) || null
    const rescueOffer = rescueRows.find(row => row.rescue_request_id === rescueId || row.id === rescueId) || null
    const action = routeOpenedAlert({ eventType: kind, booking, rescue: rescueOffer, nowMs: Date.now() })
    setIncoming(null)
    setIncomingRescue(null)
    if (action === 'test') { setNotice('Test alert opened. No trip was created.'); return }
    if (action === 'open-booking' && booking) { setOfferError(''); setIncoming(booking); setNotice(''); return }
    if (action === 'open-rescue' && rescueOffer) { setIncomingRescue(rescueOffer); setNotice(''); return }
    if (action === 'open-trip' && booking) { setSelectedId(booking.id); setTab('trips'); setNotice(''); return }
    if (action === 'expired') { setNotice('Request expired · no trip accepted'); return }
    setNotice('This offer is no longer available.')
  }
  openAlertRef.current = openAlert

  useEffect(() => {
    if (demo) return
    const actionable = new Set(bookings.filter(row => isActionableOffer(row, Date.now())).map(row => row.id))
    void Notifications.getPresentedNotificationsAsync().then(items => {
      for (const item of items) {
        const bookingId = String(item.request.content.data?.booking_id || '')
        if (!bookingId || actionable.has(bookingId)) continue
        void Notifications.dismissNotificationAsync(item.request.identifier)
      }
    }).catch(() => {})
  }, [bookings, demo])

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setAppActive(state === 'active'))
    return () => sub.remove()
  }, [])

  React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])

  useEffect(() => {
    if (!incoming && !incomingRescue) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true)
    return () => sub.remove()
  }, [incoming, incomingRescue])

  useOfferSync({
    companyId,
    enabled: !demo,
    onBookings: setBookings,
    onRescue: setRescueOffers,
    onIncoming: row => { setOfferError(''); setIncoming(row) },
    onAvailability: setAvailability,
    onError: setSyncError,
  })

  useEffect(() => {
    const ids = new Set(rescueOffers.filter(offer => isActionableRescue(offer.status, offer.expires_at, Date.now())).map(offer => offer.id + ':' + offer.expires_at))
    if (seenRescue.current) {
      const fresh = rescueOffers.find(offer => isActionableRescue(offer.status, offer.expires_at, Date.now()) && !seenRescue.current?.has(offer.id + ':' + offer.expires_at))
      if (fresh) setIncomingRescue(fresh)
    }
    seenRescue.current = ids
  }, [rescueOffers])

  useEffect(() => {
    if (!incoming) return
    const fresh = bookings.find(row => row.id === incoming.id) || incoming
    if (!isActionableOffer(fresh, now)) {
      const id = incoming.id
      const state = classifyBooking(fresh, now)
      setIncoming(null)
      setNotice(state === 'expired' ? 'Request expired · no trip accepted' : 'This offer is no longer available.')
      void dismissOfferNotifications({ bookingId: id })
      return
    }
    if (fresh !== incoming && (fresh.status !== incoming.status || fresh.decision_deadline_at !== incoming.decision_deadline_at)) {
      setIncoming(fresh)
    }
  }, [bookings, incoming, now])

  useEffect(() => {
    if (!incomingRescue) return
    const fresh = rescueOffers.find(offer => offer.rescue_request_id === incomingRescue.rescue_request_id) || incomingRescue
    if (!isActionableRescue(fresh.status, fresh.expires_at, now)) {
      const id = incomingRescue.rescue_request_id
      setIncomingRescue(null)
      void dismissOfferNotifications({ rescueId: id })
      return
    }
    if (fresh !== incomingRescue && (fresh.status !== incomingRescue.status || fresh.expires_at !== incomingRescue.expires_at)) {
      setIncomingRescue(fresh)
    }
  }, [incomingRescue, now, rescueOffers])

  const actionable = bookings.filter(booking => isActionableOffer(booking, now))
  const trips = sortActiveTrips(bookings, now)
  const openRescue = rescueOffers.filter(offer => isActionableRescue(offer.status, offer.expires_at, now))
  const selected = bookings.find(booking => booking.id === selectedId) || null
  const controls = controlsFromAvailability(availability)
  const links = companyBookingLinks(slug)
  const today = localDayBounds(now)
  const dayEarnings = earningsBetween(bookings, today.start, today.end)
  const completedToday = bookings.filter(booking => {
    const stamp = Date.parse(booking.completed_at || '')
    return Number.isFinite(stamp) && stamp >= today.start && stamp < today.end
  })
  const offer = actionable[0]
  const requestOpen = !!incoming || !!incomingRescue
  const featured = currentTrip(bookings, now)
  const claimedPending = claimedRescues.filter(rescue => {
    if (rescue.status !== 'ACCEPTED' || ['CANCELLED_BY_PASSENGER', 'EXPIRED'].includes(rescue.passenger_confirm_status || '')) return false
    if (bookings.some(booking => booking.id === rescue.booking_request_id && !!booking.completed_at)) return false
    if (rescue.created_at && Date.parse(rescue.created_at) < now - 7 * 24 * 3600 * 1000) return false
    return !rescue.booking_request_id || !bookings.some(booking => booking.id === rescue.booking_request_id && booking.status === 'accepted')
  })
  const acceptedRescues = visibleAcceptedRescues(rescueOffers, companyId, now)
  const selectedRescue = acceptedRescues.find(item => item.rescueRequestId === selectedRescueId) || null
  const alertsReady = /grant/i.test(pushPermission || '')

  async function refresh() {
    const rows = await readCompanyBookings(companyId)
    setBookings(rows)
    try { setRescueOffers(await readCompanyRescueOffers(companyId)) } catch { /* rescue may be unavailable */ }
    try { setClaimedRescues(await readClaimedRescues(companyId)); setClaimedRescueError('') }
    catch { setClaimedRescueError('Claimed Rescue status could not be refreshed.') }
  }

  async function acceptBooking(id: string) {
    const target = bookings.find(booking => booking.id === id)
    if (!target || !isActionableOffer(target, Date.now())) { setIncoming(null); setOfferError('That request expired.'); return }
    if (demo) { setIncoming(null); setOfferError('Preview only. TAXIO was not asked to accept this trip.'); return }
    setBusy(true)
    setOfferError('')
    try {
      const result = await sendOperatorAction(companyId, { action: 'accept_booking', companyId, bookingRequestId: id })
      if (!result.ok) {
        if (result.code === 'NO_LONGER_AVAILABLE') {
          setIncoming(null)
          void dismissOfferNotifications({ bookingId: id })
        }
        throw Error(result.error || result.code || 'Booking no longer available')
      }
      setIncoming(null)
      void dismissOfferNotifications({ bookingId: id })
      setSelectedRescueId(null)
      setSelectedId(id)
      setTab('trips')
      await refresh()
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Unable to accept')
    } finally { setBusy(false) }
  }

  async function declineBooking(id: string) {
    const target = bookings.find(booking => booking.id === id)
    if (!target || !isActionableOffer(target, Date.now())) { setIncoming(null); setOfferError('That request expired.'); return }
    if (demo) { setIncoming(null); setOfferError('Preview only. TAXIO was not asked to decline this trip.'); return }
    setBusy(true)
    setOfferError('')
    try {
      const result = await sendOperatorAction(companyId, { action: 'decline', companyId, bookingRequestId: id })
      if (!result.ok) throw Error(result.error || result.code || 'Unable to decline')
      setIncoming(null)
      void dismissOfferNotifications({ bookingId: id })
      await refresh()
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Unable to decline')
    } finally { setBusy(false) }
  }

  async function acceptRescue(rescueRequestId: string) {
    const offerRow = rescueOffers.find(item => item.rescue_request_id === rescueRequestId)
    if (!offerRow || !isActionableRescue(offerRow.status, offerRow.expires_at, Date.now())) { setIncomingRescue(null); setOfferError('That rescue offer expired.'); return }
    if (demo) { setIncomingRescue(null); setOfferError('Preview only. Rescue was not sent to TAXIO.'); return }
    setBusy(true)
    setOfferError('')
    try {
      const result = await sendOperatorAction(companyId, { action: 'accept', companyId, rescueRequestId })
      if (!result.ok) {
        setIncomingRescue(null)
        void dismissOfferNotifications({ rescueId: rescueRequestId })
        throw Error(result.error || result.code || 'Rescue no longer available')
      }
      setIncomingRescue(null)
      void dismissOfferNotifications({ rescueId: rescueRequestId })
      setRescueOffers(current => current.map(row => row.rescue_request_id === rescueRequestId ? {
        ...row,
        status: 'ACCEPTED',
        company_id: companyId,
        rescue: row.rescue ? {
          ...row.rescue,
          status: 'ACCEPTED',
          accepted_by_company_id: companyId,
          passenger_confirm_status: row.rescue.passenger_confirm_status || 'WAITING_PASSENGER_CONFIRMATION',
        } : row.rescue,
      } : row))
      setSelectedId(null)
      setSelectedRescueId(rescueRequestId)
      setTab('trips')
      await refresh()
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Unable to claim rescue')
    } finally { setBusy(false) }
  }

  async function progress(action: ProgressAction, booking: DriverBooking | null = selected) {
    if (!booking || demo) { setOfferError(demo ? 'Preview only. Trip progress was not sent.' : 'Select an accepted trip.'); return }
    setBusy(true)
    setOfferError('')
    try {
      const result = await sendOperatorAction(companyId, { action, companyId, bookingRequestId: booking.id })
      if (!result.ok) throw Error(result.error || result.code || t.notConfirmed)
      if (result.driverPickupStatus) {
        setBookings(current => current.map(row => row.id === booking.id ? { ...row, driver_pickup_status: result.driverPickupStatus } : row))
      }
      const rows = await readCompanyBookings(companyId)
      setBookings(rows)
      try { setRescueOffers(await readCompanyRescueOffers(companyId)) } catch { /* rescue may be unavailable */ }
      if (action === 'complete_trip') {
        const fresh = rows.find(row => row.id === booking.id)
        if (!fresh?.completed_at) throw Error(t.notConfirmed)
        setSelectedId(null)
        setTab('home')
        setNotice(t.tripCompleted)
      }
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Update failed')
    } finally { setBusy(false) }
  }

  async function persistAvailability(online: boolean, acceptNew: boolean) {
    const next = availabilityFromControls(online, acceptNew)
    if (demo) { setOfferError('Preview only. Availability was not changed.'); return }
    setBusy(true)
    try {
      await setCompanyAvailability(companyId, next)
      setAvailability(next)
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Unable to update availability')
    } finally { setBusy(false) }
  }


  function stageOf(booking: DriverBooking): 1 | 2 | 3 | 4 | 5 {
    if (booking.completed_at) return 5
    const progress = pickupProgress(booking.driver_pickup_status)
    if (progress === 'arrived') return onboard[booking.id] ? 4 : 3
    if (progress === 'on_way') return 2
    return 1
  }

  function tripKind(booking: DriverBooking) {
    if (!booking.pickup_address || /missing/i.test(booking.pickup_address)) return 'Needs pickup address'
    const ride = Date.parse(booking.ride_datetime || '')
    if (!Number.isFinite(ride)) return 'Direct booking'
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    const rideDay = new Date(ride)
    rideDay.setHours(0, 0, 0, 0)
    return rideDay.getTime() > start.getTime() ? 'Scheduled booking' : 'Direct booking'
  }

  const stageName = ['', 'Confirmed', 'On the way', 'Arrived', 'Passenger onboard', 'Completed']
  const stageAction = ['', "I'm on my way", "I've arrived", 'Start trip', 'Complete trip']

  function sumFares(rows: DriverBooking[]) {
    const amounts = rows.map(row => Number(row.estimated_price_eur)).filter(amount => Number.isFinite(amount))
    return amounts.length ? amounts.reduce((sum, amount) => sum + amount, 0) : null
  }

  async function advance(booking: DriverBooking) {
    const stage = stageOf(booking)
    if (stage === 4) { setConfirming(true); return }
    if (stage === 3) { setOnboard(current => ({ ...current, [booking.id]: true })); return }
    await progress(stage === 1 ? 'mark_on_way' : 'mark_arrived', booking)
  }

  async function progressRescue(action: ProgressAction, rescueRequestId: string) {
    if (demo) { setOfferError('Preview only. Trip progress was not sent.'); return }
    setBusy(true)
    setOfferError('')
    try {
      const result = await sendOperatorAction(companyId, { action, companyId, rescueRequestId })
      if (!result.ok) throw Error(result.error || result.code || t.notConfirmed)
      if (result.driverPickupStatus) setRescueDetail(current => current && current.id === rescueRequestId ? { ...current, status: result.driverPickupStatus || null } : current)
      await refresh()
      if (action === 'complete_trip') {
        setSelectedRescueId(null)
        setTab('home')
        setNotice(t.tripCompleted)
      }
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Update failed')
    } finally { setBusy(false) }
  }

  async function finishTrip() {
    setConfirming(false)
    await progress('complete_trip')
  }

  async function openNav(address: string) {
    const choice = await new Promise<'waze' | 'google' | null>(resolve => {
      Alert.alert('Navigate', address, [
        { text: 'Waze', onPress: () => resolve('waze') },
        { text: 'Google Maps', onPress: () => resolve('google') },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ])
    })
    if (!choice) return
    const url = navigationUrl(address, choice)
    if (!url) { setNotice(t.navUnavailable); return }
    try { await Linking.openURL(url) } catch { setNotice(t.navFailed) }
  }

  const resumed = useRef(false)
  useEffect(() => {
    if (resumed.current || incoming || incomingRescue) return
    const current = currentTrip(bookings, Date.now())
    if (current && isUnderway(current)) {
      resumed.current = true
      setSelectedId(current.id)
      setSelectedRescueId(null)
      setTab('trips')
    }
  }, [bookings, incoming, incomingRescue])

  const rescueWatch = selectedRescue ? selectedRescue.rescueRequestId + ':' + selectedRescue.phase : ''
  useEffect(() => {
    if (demo || !selectedRescue || selectedRescue.phase !== 'confirmed') return
    const rescueRequestId = selectedRescue.rescueRequestId
    let active = true
    void sendOperatorAction(companyId, { action: 'winner_details', companyId, rescueRequestId }).then(result => {
      if (!active || !result.ok) return
      setRescueDetail({
        id: rescueRequestId,
        status: result.driverPickupStatus || null,
        name: result.passengerName || null,
        phone: result.passengerPhone || null,
        pickup: result.pickup || null,
        dropoff: result.dropoff || null,
      })
    })
    return () => { active = false }
  }, [companyId, demo, rescueWatch])

  const requestBooking = incoming
  const rescueRow = incomingRescue
  const latest = completedToday.slice().sort((a, b) => Date.parse(b.completed_at || '') - Date.parse(a.completed_at || ''))[0] || null
  const completed = bookings
    .filter(booking => booking.completed_at && String(booking.status || '').toLowerCase() === 'accepted')
    .sort((a, b) => Date.parse(b.completed_at || '') - Date.parse(a.completed_at || ''))
  const tripValue = dayEarnings.estimatedTotalEur == null ? '€0.00' : euro(dayEarnings.estimatedTotalEur)

  function routeOf(pickup?: string | null, dropoff?: string | null) {
    return shortPlace(pickup) + ' → ' + shortPlace(dropoff)
  }

  function priceOf(booking: DriverBooking) {
    return booking.estimated_price_eur == null ? t.unavailable : fareLabel(Number(booking.estimated_price_eur), booking.price_currency)
  }

  function statusOf(booking: DriverBooking) {
    const progress = pickupProgress(booking.driver_pickup_status)
    if (progress === 'arrived') return t.arrived
    if (progress === 'on_way') return t.onTheWay
    return t.tripAccepted
  }

  function nextStep(booking: DriverBooking): { label: string; action: ProgressAction } {
    const progress = pickupProgress(booking.driver_pickup_status)
    if (progress === 'arrived') return { label: t.completeTrip, action: 'complete_trip' }
    if (progress === 'on_way') return { label: t.iveArrived, action: 'mark_arrived' }
    return { label: t.onMyWay, action: 'mark_on_way' }
  }

  function askComplete(run: () => void) {
    Alert.alert(t.completeAsk, t.completeHint, [
      { text: t.cancel, style: 'cancel' },
      { text: t.confirm, onPress: run },
    ])
  }

  function runBookingStep(booking: DriverBooking) {
    const step = nextStep(booking)
    if (step.action === 'complete_trip') askComplete(() => { void progress('complete_trip', booking) })
    else void progress(step.action, booking)
  }

  function scheduledText(iso?: string | null) {
    if (!iso || isRideNow({ ride_datetime: iso }, now)) return null
    return pickupWhen(iso, now)
  }

  const rescueScheduled = rescueRow?.rescue?.preview_ride_datetime && !isRideNow({ ride_datetime: rescueRow.rescue.preview_ride_datetime }, now)
    ? pickupWhen(rescueRow.rescue.preview_ride_datetime, now)
    : null

  const tripCard = { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, padding: 14 }

  let body: React.ReactNode = null
  if (tab === 'settings') {
    body = (
      <SettingsScreen
        companyName={companyName}
        slogan={slogan}
        vatNumber={vatNumber}
        phone={phone}
        notificationsOn={alertsReady}
        testBusy={testAlertBusy}
        onTestAlert={demo ? undefined : onTestAlert}
        onLogout={onSignOut}
      />
    )
  } else if (tab === 'trips' && selected) {
    const step = nextStep(selected)
    const address = navigationTarget(selected) === 'dropoff' ? selected.dropoff_address : selected.pickup_address
    body = (
      <ActiveTrip
        status={statusOf(selected)}
        fare={priceOf(selected)}
        pickup={selected.pickup_address || t.addressMissing}
        dropoff={selected.dropoff_address || t.addressMissing}
        whenText={pickupWhen(selected.ride_datetime, now)}
        passenger={selected.customer_name || null}
        phone={selected.customer_phone || null}
        primaryLabel={step.label}
        busy={busy}
        onPrimary={() => runBookingStep(selected)}
        onNavigate={() => { void openNav(String(address || '')) }}
        onCall={() => { if (selected.customer_phone) void Linking.openURL('tel:' + selected.customer_phone) }}
        onBack={() => { setSelectedId(null); setTab('trips') }}
      />
    )
  } else if (tab === 'trips' && selectedRescue) {
    const waiting = selectedRescue.phase === 'waiting'
    const detail = rescueDetail && rescueDetail.id === selectedRescue.rescueRequestId ? rescueDetail : null
    const progress = pickupProgress(detail?.status)
    const step = waiting ? null : progress === 'arrived'
      ? { label: t.completeTrip, action: 'complete_trip' as const }
      : progress === 'on_way'
        ? { label: t.iveArrived, action: 'mark_arrived' as const }
        : { label: t.onMyWay, action: 'mark_on_way' as const }
    const pickup = detail?.pickup || selectedRescue.pickup || t.addressMissing
    const dropoff = detail?.dropoff || selectedRescue.dropoff || t.addressMissing
    const address = !waiting && progress === 'arrived' ? dropoff : pickup
    body = (
      <ActiveTrip
        status={waiting ? t.waitingPassenger : progress === 'arrived' ? t.arrived : progress === 'on_way' ? t.onTheWay : t.tripAccepted}
        fare={selectedRescue.fareText}
        pickup={pickup}
        dropoff={dropoff}
        whenText={pickupWhen(selectedRescue.whenIso, now)}
        passenger={detail?.name || null}
        phone={waiting ? null : detail?.phone || null}
        primaryLabel={step?.label || null}
        busy={busy}
        waiting={waiting}
        onPrimary={() => {
          if (!step) return
          if (step.action === 'complete_trip') askComplete(() => { void progressRescue('complete_trip', selectedRescue.rescueRequestId) })
          else void progressRescue(step.action, selectedRescue.rescueRequestId)
        }}
        onNavigate={() => { void openNav(address) }}
        onCall={() => { if (detail?.phone) void Linking.openURL('tel:' + detail.phone) }}
        onBack={() => { setSelectedRescueId(null); setTab('trips') }}
      />
    )
  } else if (tab === 'trips') {
    body = (
      <View style={{ gap: 14 }}>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{t.trips}</Text>
        <Text style={{ color: colors.muted, fontWeight: '700' }}>{t.active}</Text>
        {trips.map(booking => (
          <Pressable key={booking.id} accessibilityRole="button" accessibilityLabel={routeOf(booking.pickup_address, booking.dropoff_address)} onPress={() => { setSelectedRescueId(null); setSelectedId(booking.id) }} style={tripCard}>
            <Text style={{ color: '#FFCC00', fontSize: 12, fontWeight: '800' }}>{statusOf(booking)}</Text>
            <Text style={{ color: colors.text, fontWeight: '700', marginTop: 4 }}>{routeOf(booking.pickup_address, booking.dropoff_address)}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{pickupWhen(booking.ride_datetime, now)} · {priceOf(booking)}</Text>
          </Pressable>
        ))}
        {acceptedRescues.map(item => (
          <Pressable key={item.rescueRequestId} accessibilityRole="button" accessibilityLabel={t.rescue} onPress={() => { setSelectedId(null); setSelectedRescueId(item.rescueRequestId) }} style={tripCard}>
            <Text style={{ color: '#FFCC00', fontSize: 12, fontWeight: '800' }}>{item.phase === 'waiting' ? t.waitingPassenger : t.rescue}</Text>
            <Text style={{ color: colors.text, fontWeight: '700', marginTop: 4 }}>{routeOf(item.pickup, item.dropoff)}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{item.fareText}</Text>
          </Pressable>
        ))}
        {claimedPending.map(claim => (
          <View key={claim.id} style={tripCard}>
            <Text style={{ color: '#FFCC00', fontSize: 12, fontWeight: '800' }}>{t.rescue}</Text>
            <Text style={{ color: colors.text, fontWeight: '700', marginTop: 4 }}>{routeOf(claim.preview_pickup_label, claim.preview_dropoff_label)}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{claim.passenger_confirm_status === 'CONFIRMED' ? t.tripAccepted : t.waitingPassenger}</Text>
          </View>
        ))}
        {trips.length === 0 && acceptedRescues.length === 0 && claimedPending.length === 0 ? <Text style={{ color: colors.muted }}>{t.noTrips}</Text> : null}
        {claimedRescueError ? <Text style={{ color: colors.warn }}>{claimedRescueError}</Text> : null}
        <Text style={{ color: colors.muted, fontWeight: '700', marginTop: 6 }}>{t.completed}</Text>
        {completed.slice(0, 20).map(booking => (
          <View key={booking.id} style={tripCard}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{routeOf(booking.pickup_address, booking.dropoff_address)}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{pickupWhen(booking.completed_at || booking.ride_datetime, now)} · {priceOf(booking)}</Text>
          </View>
        ))}
        {completed.length === 0 ? <Text style={{ color: colors.muted }}>{t.noActivity}</Text> : null}
        {offer ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t.incomingTrip} onPress={() => { setOfferError(''); setIncoming(offer) }} style={tripCard}>
            <Text style={{ color: '#FFCC00', fontWeight: '800' }}>{t.incomingTrip}</Text>
            <Text style={{ color: colors.text, marginTop: 4 }}>{routeOf(offer.pickup_address, offer.dropoff_address)}</Text>
          </Pressable>
        ) : null}
      </View>
    )
  } else {
    body = (
      <HomeDashboard
        online={controls.online}
        busy={busy}
        todayTrips={completedToday.length}
        tripValue={tripValue}
        rescueCount={openRescue.length}
        currentLabel={featured ? statusOf(featured) : null}
        currentRoute={featured ? routeOf(featured.pickup_address, featured.dropoff_address) : null}
        latestRoute={latest ? routeOf(latest.pickup_address, latest.dropoff_address) : null}
        latestWhen={latest ? pickupWhen(latest.completed_at || latest.ride_datetime, now) : null}
        latestFare={latest ? priceOf(latest) : null}
        onToggleOnline={() => { void persistAvailability(!controls.online, !controls.online) }}
        onShareQr={() => setPanel('qr')}
        onOpenCurrent={() => { if (featured) { setSelectedRescueId(null); setSelectedId(featured.id); setTab('trips') } }}
        onViewAll={() => { setSelectedId(null); setSelectedRescueId(null); setTab('trips') }}
        onRescue={() => { if (openRescue[0]) setIncomingRescue(openRescue[0]) }}
      />
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <CompanyHeader name={companyName} logoUrl={logoUrl} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }}>
        {body}
        {syncError ? <Text style={{ color: colors.danger, marginTop: 10 }}>{syncError}</Text> : null}
        {offerError ? <Text style={{ color: colors.danger, marginTop: 10 }}>{offerError}</Text> : null}
        {notice ? <Text style={{ color: colors.warn, fontSize: 12, marginTop: 10 }}>{notice}</Text> : null}
      </ScrollView>
      <TabBar tab={tab === 'trips' ? 'trips' : tab} onChange={next => { setTab(next); setPanel(''); if (next !== 'trips') { setSelectedId(null); setSelectedRescueId(null) } }} />
      <QrSheet
        visible={panel === 'qr'}
        companyName={companyName}
        pageUrl={links.page}
        qrUrl={links.qr}
        shareUrl={links.share}
        onClose={() => setPanel('')}
        onCopied={setNotice}
      />
      {!demo && requestBooking ? (
        <IncomingOffer
          offer={requestBooking}
          now={now}
          busy={busy}
          actionsEnabled={actions}
          error={offerError}
          onAccept={() => { void acceptBooking(requestBooking.id) }}
          onDecline={() => { void declineBooking(requestBooking.id) }}
        />
      ) : null}
      {!demo && !requestBooking && rescueRow ? (
        <FullScreenRequest
          visible
          kind={t.rescue}
          pickup={rescueRow.rescue?.preview_pickup_label}
          dropoff={rescueRow.rescue?.preview_dropoff_label}
          whenText={rescueScheduled}
          fareText={rescueFareLabel(rescueRow.rescue?.preview_estimated_price)}
          deadline={rescueRow.expires_at}
          now={now}
          busy={busy}
          error={offerError}
          actionsEnabled={actions}
          onAccept={() => { void acceptRescue(rescueRow.rescue_request_id) }}
          onDecline={() => { setIncomingRescue(null); setNotice('') }}
        />
      ) : null}
      <OfferSound
        active={appActive && !demo && ((!!requestBooking && (secondsRemaining(requestBooking.decision_deadline_at, now) ?? 0) > 0) || (!requestBooking && !!rescueRow && (secondsRemaining(rescueRow.expires_at, now) ?? 0) > 0))}
        offerId={requestBooking ? requestBooking.id : rescueRow ? rescueRow.rescue_request_id : null}
      />
    </View>
  )
}
