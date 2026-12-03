import React, { useEffect, useRef, useState } from 'react'
import { Alert, AppState, Linking, Modal, SafeAreaView, ScrollView, Text, View } from 'react-native'

const columns = 'id,pickup_address,dropoff_address,ride_datetime,driver_pickup_status,completed_at'
const unfinished = (db, companyId) => db.from('booking_requests').select(columns)
  .eq('company_id', companyId).eq('status', 'accepted').is('completed_at', null)

export function ActiveBookings({ db, companyId, token, selectedId, onSelect, onComplete, t, button, styles, apiOrigin }) {
  const [bookings, setBookings] = useState([])
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [detailStatus, setDetailStatus] = useState('loading')
  const [actionError, setActionError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [revision, resync] = useState(0)
  const generation = useRef(0)
  const locked = useRef(false)
  const mounted = useRef(true)
  const currentId = useRef(selectedId)
  currentId.current = selectedId

  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    let live = true
    let reading = false
    const load = async () => {
      if (reading || locked.current) return
      reading = true
      const version = generation.current
      try {
        const [list, focused] = await Promise.all([
          unfinished(db, companyId).order('ride_datetime', { ascending: true }).limit(50),
          selectedId ? unfinished(db, companyId).eq('id', selectedId).maybeSingle() : null,
        ])
        if (!live || version !== generation.current) return
        setLoadError(Boolean(list.error))
        if (!list.error) setBookings(list.data || [])
        if (focused && currentId.current === selectedId) {
          if (focused.error) setDetailStatus('error')
          else {
            setDetail(focused.data || null)
            setDetailStatus(focused.data ? 'ready' : 'missing')
          }
        }
      } catch {
        if (live && version === generation.current) {
          setLoadError(true)
          if (selectedId) setDetailStatus('error')
        }
      } finally {
        reading = false
        if (live) setLoading(false)
      }
    }
    void load()
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load() }, 10000)
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void load() })
    return () => { live = false; clearInterval(timer); sub.remove() }
  }, [db, companyId, token, selectedId, revision])

  const selected = detailStatus === 'ready' && detail?.id === selectedId ? detail : null
  const arrived = selected?.driver_pickup_status === 'ARRIVED'
  const underway = selected?.driver_pickup_status === 'ON_THE_WAY'
  const activeStage = arrived ? t('Arrived','Arrivé','Aangekomen') : underway ? t('On the way','En route','Onderweg') : t('Accepted','Acceptée','Geaccepteerd')
  const retry = () => { setActionError(null); resync(n => n+1) }
  const close = () => {
    if (locked.current) return
    setDetail(null)
    setDetailStatus('loading')
    setActionError(null)
    onSelect(null)
  }
  const action = async (name, id) => {
    if (!selected || !id || currentId.current !== id || selected.id !== id || locked.current || !token) return
    locked.current = true
    generation.current += 1
    setBusy(true)
    setActionError(null)
    try {
      const response = await fetch(apiOrigin+'/api/rescue', {
        method: 'POST',
        headers: { Authorization: 'Bearer '+token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: name, companyId, bookingRequestId: id }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || data?.ok !== true) throw Error(data?.error || data?.code || 'Trip update failed')
      if (!mounted.current || currentId.current !== id) return
      if (name === 'complete_trip') {
        setBookings(rows => rows.filter(row => row.id !== id))
        setDetail(null)
        setDetailStatus('loading')
        onSelect(null)
        onComplete()
      } else {
        const status = name === 'mark_on_way' ? 'ON_THE_WAY' : 'ARRIVED'
        setDetail(row => row?.id === id ? { ...row, driver_pickup_status: status } : row)
      }
    } catch (error) {
      if (mounted.current && currentId.current === id) setActionError({ id, text: error.message })
    } finally {
      locked.current = false
      if (mounted.current) {
        setBusy(false)
        resync(n => n+1)
      }
    }
  }
  const navigate = async address => {
    if (!address) return
    setActionError(null)
    try {
      await Linking.openURL('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(address))
    } catch {
      setActionError({ id: selectedId, text: t('Could not open Maps','Impossible d’ouvrir Maps','Maps kon niet worden geopend') })
    }
  }
  const formatTime = iso => iso ? new Date(iso).toLocaleString() : ''
  const currentError = actionError?.id === selectedId ? actionError.text : null

  return <>
    <Text style={styles.title}>{t('Active bookings','Réservations en cours','Actieve boekingen')}</Text>
    {loadError ? <>
      <Text style={styles.muted}>{t('Could not refresh active bookings.','Actualisation impossible.','Actieve boekingen konden niet worden vernieuwd.')}</Text>
      {button(t('Retry','Réessayer','Opnieuw'),retry,true,busy)}
    </> : !bookings.length && <Text style={styles.muted}>{loading ? t('Loading…','Chargement…','Laden…') : t('No active bookings','Aucune réservation en cours','Geen actieve boekingen')}</Text>}
    {bookings.map(row => <View key={row.id} style={styles.card}>
      <Text style={styles.text}>{row.pickup_address || '—'} → {row.dropoff_address || '—'}</Text>
      {!!row.ride_datetime && <Text style={styles.muted}>{formatTime(row.ride_datetime)}</Text>}
      {button(t('Open trip','Ouvrir la course','Rit openen'),()=>{setDetailStatus('loading');setActionError(null);onSelect(row.id)},true)}
    </View>)}
    <Modal visible={!!selectedId} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.title}>{t('Active trip','Course en cours','Actieve rit')}</Text>
          {selected ? <View style={styles.card}>
            <Text style={styles.title}>{activeStage}</Text>
            <Text style={styles.muted}>{t('Pickup','Départ','Ophalen')}</Text>
            <Text style={styles.text}>{selected.pickup_address || '—'}</Text>
            <Text style={styles.muted}>{t('Destination','Destination','Bestemming')}</Text>
            <Text style={styles.text}>{selected.dropoff_address || '—'}</Text>
            {!!selected.ride_datetime && <Text style={styles.muted}>{formatTime(selected.ride_datetime)}</Text>}
            {button(arrived?t('Navigate to destination','Itinéraire vers la destination','Naar bestemming navigeren'):t('Navigate to pickup','Itinéraire vers le départ','Naar ophaalpunt navigeren'),
              ()=>navigate(arrived?selected.dropoff_address:selected.pickup_address),true,busy||!(arrived?selected.dropoff_address:selected.pickup_address))}
            {arrived ? button(t('Complete trip','Terminer la course','Rit afronden'),()=>{
              const id = selected.id
              Alert.alert(t('Complete this trip?','Terminer cette course ?','Deze rit afronden?'),'',[
                {text:t('Cancel','Annuler','Annuleren'),style:'cancel'},
                {text:t('Complete','Terminer','Afronden'),onPress:()=>action('complete_trip',id)},
              ])
            },false,busy)
              : underway ? button(t('I’ve arrived','Je suis arrivé','Ik ben aangekomen'),()=>action('mark_arrived',selected.id),false,busy)
              : button(t('I’m on my way','Je suis en route','Ik ben onderweg'),()=>action('mark_on_way',selected.id),false,busy)}
          </View> : <>
            <Text style={styles.muted}>{detailStatus==='missing'
              ? t('This trip is no longer active.','Cette course n’est plus active.','Deze rit is niet meer actief.')
              : detailStatus==='error'
                ? t('Could not load the trip.','Impossible de charger la course.','De rit kon niet worden geladen.')
                : t('Loading trip…','Chargement de la course…','Rit laden…')}</Text>
            {detailStatus!=='loading' && button(t('Refresh','Actualiser','Vernieuwen'),retry,true,busy)}
          </>}
          {!!currentError && <Text accessibilityLiveRegion="polite" style={styles.text}>{currentError}</Text>}
          {button(t('Back to trips','Retour aux courses','Terug naar ritten'),close,true,busy)}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>
}
