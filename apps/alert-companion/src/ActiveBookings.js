import React, { useEffect, useRef, useState } from 'react'
import { Alert, AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { navigationUrl } from './navigationLinks'
import { OutlineIcon } from './OutlineIcon'
import { fetchRescueDetails, rescueDetail, rescueRequestId } from './rescueTrips.mjs'

const columns = 'id,pickup_address,dropoff_address,ride_datetime,driver_pickup_status,completed_at,estimated_price_eur,price_currency'
const unfinished = (db, companyId) => db.from('booking_requests').select(columns)
  .eq('company_id', companyId).eq('status', 'accepted').is('completed_at', null)

export function ActiveBookings({ db, companyId, token, selectedId, rescueTrips=[], rescuePreview, compact=false, dark=true, locale='en-BE', onSelect, onComplete, t, button, styles, apiOrigin }) {
  const [bookings, setBookings] = useState([])
  const [detail, setDetail] = useState(null)
  const [navigationId, setNavigationId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [detailStatus, setDetailStatus] = useState('loading')
  const [actionError, setActionError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [revision, resync] = useState(0)
  const generation = useRef(0)
  const locked = useRef(false)
  const mounted = useRef(true)
  const selectedRescue = rescueRequestId(selectedId)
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
          !selectedId ? null : selectedRescue
            ? fetchRescueDetails(apiOrigin,token,selectedRescue)
              .then(data=>rescueDetail(selectedRescue,data,companyId)).catch(()=>({state:'error',row:null}))
            : unfinished(db, companyId).eq('id', selectedId).maybeSingle()
              .then(result=>({state:result.error?'error':result.data?'ready':'missing',row:result.data||null})),
        ])
        if (!live || version !== generation.current) return
        setLoadError(Boolean(list.error))
        if (!list.error) setBookings(list.data || [])
        if (focused && currentId.current === selectedId) {
          setDetail(focused.row)
          setDetailStatus(focused.state)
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
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load() }, selectedRescue ? 5000 : 10000)
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void load() })
    return () => { live = false; clearInterval(timer); sub.remove() }
  }, [apiOrigin, db, companyId, token, selectedId, selectedRescue, revision])

  const pendingPreview = rescuePreview?.id===selectedId ? rescuePreview
    : rescueTrips.find(row=>row.id===selectedId&&row.waiting)
  const isPending = row => row?.waiting && !(Date.parse(row.confirm_deadline || '')<=Date.now())
  const selected = detailStatus==='ready' && detail?.id===selectedId ? detail
    : selectedRescue && (detailStatus==='loading'||detailStatus==='error') && isPending(pendingPreview) ? pendingPreview : null
  const waiting = !!selected?.waiting
  const [closedRescues, setClosedRescues] = useState([])
  const allTrips = [...rescueTrips.filter(row=>!closedRescues.includes(row.id) && (!row.waiting||isPending(row))),...bookings]
  const arrived = selected?.driver_pickup_status === 'ARRIVED'
  const underway = selected?.driver_pickup_status === 'ON_THE_WAY'
  const activeStage = waiting ? t('Awaiting passenger','En attente du passager','Wacht op de passagier') : arrived ? t('Arrived','Arrivé','Aangekomen') : underway ? t('On the way','En route','Onderweg') : t('Confirmed','Confirmée','Bevestigd')
  const retry = () => { setActionError(null); resync(n => n+1) }
  const close = () => {
    if (locked.current) return
    setDetail(null)
    setDetailStatus('loading')
    setActionError(null)
    onSelect(null)
  }
  const action = async (name, id) => {
    if (!selected || waiting || !id || currentId.current !== id || selected.id !== id || locked.current || !token) return
    locked.current = true
    generation.current += 1
    setBusy(true)
    setActionError(null)
    try {
      const response = await fetch(apiOrigin+'/api/rescue', {
        method: 'POST',
        headers: { Authorization: 'Bearer '+token, 'Content-Type': 'application/json' },
        body: JSON.stringify({action:name,companyId,...(selectedRescue?{rescueRequestId:selectedRescue}:{bookingRequestId:id})}),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || data?.ok !== true) throw Error(data?.error || data?.code || 'Trip update failed')
      if (!mounted.current || currentId.current !== id) return
      if (name === 'complete_trip') {
        if (selectedRescue) setClosedRescues(rows=>[...rows,id])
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
  const launch = async (provider, address, id) => {
    const url = navigationUrl(provider,address)
    if (!url || !mounted.current || currentId.current !== id || locked.current) return
    setNavigationId(null)
    setActionError(null)
    try {
      await Linking.openURL(url)
    } catch {
      if (mounted.current && currentId.current === id) setActionError({id,text:t(
        'Could not open navigation. Try the other option.',
        'Impossible d’ouvrir la navigation. Essayez l’autre option.',
        'Navigatie kon niet worden geopend. Probeer de andere optie.')})
    }
  }
  const formatTime = iso => {
    const date = new Date(iso)
    return iso && Number.isFinite(date.getTime()) ? date.toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}) : ''
  }
  const currentError = actionError && actionError.id === selectedId ? actionError.text : null
  const estimate = selected?.estimated_price_eur
  const fare = selected?.preview_fare || (estimate != null && estimate !== '' && Number.isFinite(Number(estimate))
    && (!selected.price_currency || selected.price_currency.toUpperCase()==='EUR')
    ? new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(Number(estimate)) : null)
  const accent = dark?'#FFCC00':'#805B00'
  const stroke = dark?'#3A4C68':'#D4DAE4'
  const positive = waiting ? (dark?'#FFDA81':'#745000') : underway ? (dark?'#A1D4FF':'#165890') : (dark?'#82E9AC':'#216538')
  const badge = waiting ? (dark?'#43331A':'#FFF2D3') : underway ? (dark?'#183653':'#E3F0FF') : (dark?'#15362C':'#DCF4E3')
  const foreground = styles.text.color
  const muted = styles.muted.color
  const route = row => <View style={[styles.routeCard,ui.route,{borderColor:stroke}]}>
    <View style={ui.stop}><OutlineIcon name="pickup" color={accent}/><View style={ui.address}>
      <Text style={styles.muted}>{t('Pickup','Départ','Ophalen')}</Text>
      <Text style={[styles.text,ui.place]}>{row.pickup_address || '—'}</Text>
    </View></View>
    <View style={ui.stop}><OutlineIcon name="pin" color={dark?'#FFA4A8':'#A83137'}/><View style={ui.address}>
      <Text style={styles.muted}>{t('Destination','Destination','Bestemming')}</Text>
      <Text style={[styles.text,ui.place]}>{row.dropoff_address || '—'}</Text>
    </View></View>
    {!!formatTime(row.ride_datetime)&&<View style={[ui.stop,ui.time,{borderColor:stroke}]}>
      <OutlineIcon name="clock" color={muted}/>
      <Text style={[styles.muted,ui.address]}>{formatTime(row.ride_datetime)}</Text>
    </View>}
  </View>
  if (compact) {
    const row = allTrips.find(item=>['ON_THE_WAY','ARRIVED'].includes(item.driver_pickup_status)) || allTrips[0]
    if (!row || (loadError && !rescueRequestId(row.id))) return null
    return <View style={[styles.card,ui.resume]}>
      <Text style={styles.link}>{(rescueRequestId(row.id)?t('Rescue trip','Course Rescue','Rescue-rit'):t('Active trip','Course en cours','Actieve rit')).toLocaleUpperCase()}</Text>
      {row.waiting&&<Text style={styles.muted}>{t('Awaiting passenger confirmation','En attente de confirmation du passager','Wacht op bevestiging door de passagier')}</Text>}
      <Text numberOfLines={2} style={styles.title}>{row.pickup_address || '—'}</Text>
      <Text numberOfLines={2} style={styles.text}>→  {row.dropoff_address || '—'}</Text>
      {!!row.ride_datetime && <Text style={styles.muted}>{formatTime(row.ride_datetime)}</Text>}
      {button(t('Resume trip','Reprendre la course','Rit hervatten'),()=>onSelect(row.id))}
    </View>
  }
  const nextLabel = arrived ? t('Complete trip','Terminer la course','Rit afronden')
    : underway ? t('I’ve arrived','Je suis arrivé','Ik ben aangekomen')
    : t('I’m on my way','Je suis en route','Ik ben onderweg')
  const nextAction = () => {
    if (!selected || waiting || locked.current) return
    const id = selected.id
    if (!arrived) return action(underway?'mark_arrived':'mark_on_way',id)
    Alert.alert(t('Complete this trip?','Terminer cette course ?','Deze rit afronden?'),'',[
      {text:t('Cancel','Annuler','Annuleren'),style:'cancel'},
      {text:t('Complete','Terminer','Afronden'),onPress:()=>action('complete_trip',id)},
    ])
  }
  const navAddress = selected && (arrived ? selected.dropoff_address : selected.pickup_address)
  const showNavigation = !!selected && !waiting && navigationId===selectedId
  const navDisabled = busy || !navigationUrl('google',navAddress)
  const modalClose = () => {
    if (showNavigation) setNavigationId(null)
    else { setNavigationId(null); close() }
  }
  const closeLabel = t('Close','Fermer','Sluiten')
  const closeButton = <TouchableOpacity accessibilityRole="button" accessibilityLabel={closeLabel}
    disabled={busy} onPress={modalClose} style={[ui.close,{borderColor:stroke}]}>
    <OutlineIcon name="x" color={foreground} size={19}/>
  </TouchableOpacity>
  return <>
    <Text style={styles.title}>{t('Active bookings','Réservations en cours','Actieve boekingen')}</Text>
    {loadError ? <>
      <Text style={styles.muted}>{t('Could not refresh active bookings.','Actualisation impossible.','Actieve boekingen konden niet worden vernieuwd.')}</Text>
      {button(t('Retry','Réessayer','Opnieuw'),retry,true,busy)}
    </> : !allTrips.length && <Text style={styles.muted}>{loading ? t('Loading…','Chargement…','Laden…') : t('No active bookings','Aucune réservation en cours','Geen actieve boekingen')}</Text>}
    {allTrips.map(row => <View key={row.id} style={styles.card}>
      {rescueRequestId(row.id)&&<Text style={styles.link}>{row.waiting
        ? t('Rescue · Awaiting passenger','Rescue · En attente du passager','Rescue · Wacht op passagier')
        : t('Rescue trip','Course Rescue','Rescue-rit')}</Text>}
      <Text style={styles.text}>{row.pickup_address || '—'} → {row.dropoff_address || '—'}</Text>
      {!!row.ride_datetime && <Text style={styles.muted}>{formatTime(row.ride_datetime)}</Text>}
      {button(t('Open trip','Ouvrir la course','Rit openen'),()=>{setDetailStatus('loading');setActionError(null);onSelect(row.id)},true)}
    </View>)}
    <Modal visible={!!selectedId} animationType="slide" transparent onRequestClose={modalClose}>
      <View style={ui.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={modalClose}/>
        <View accessibilityViewIsModal style={[styles.tripSheet,ui.sheet,{borderColor:stroke}]}>
          <View style={[ui.handle,{backgroundColor:stroke}]}/>
          <View style={ui.headingRow}>
            <Text accessibilityRole="header" style={[styles.title,ui.heading]}>
              {showNavigation?t('Open navigation with','Ouvrir la navigation avec','Open navigatie met'):selectedRescue?t('Rescue trip','Course Rescue','Rescue-rit'):t('Current trip','Course en cours','Huidige rit')}
            </Text>
            {closeButton}
          </View>
          <ScrollView bounces={false} style={ui.scroller} contentContainerStyle={ui.content}>
            {showNavigation ? <>
              <View style={ui.stop}>
                <OutlineIcon name={arrived?'pin':'pickup'} color={accent}/>
                <View style={ui.address}>
                  <Text style={styles.muted}>{arrived?t('Destination','Destination','Bestemming'):t('Pickup','Départ','Ophalen')}</Text>
                  <Text style={[styles.text,ui.place]}>{navAddress}</Text>
                </View>
              </View>
              {[['google','Google Maps','pin'],['waze','Waze','waze']].map(([provider,label,icon])=>
                <TouchableOpacity key={provider} accessibilityRole="button" onPress={()=>launch(provider,navAddress,selectedId)}
                  style={[styles.routeCard,ui.provider,{borderColor:stroke}]}>
                  <View style={[ui.providerIcon,{backgroundColor:dark?'#263D58':'#DBEAF8'}]}>
                    <OutlineIcon name={icon} color={dark?'#BFE0FF':'#245985'} size={22}/>
                  </View>
                  <Text style={[styles.title,ui.address]}>{label}</Text>
                  <OutlineIcon name="chevron" color={muted} size={18}/>
                </TouchableOpacity>)}
            </> : selected ? <>
              <View style={ui.summary}>
                <View style={[ui.badge,{backgroundColor:badge}]}>
                  <View style={[ui.statusDot,{backgroundColor:positive}]}/>
                  <Text style={[ui.badgeText,{color:positive}]}>{activeStage}</Text>
                </View>
                {!!fare&&<View style={ui.estimate}>
                  <Text style={styles.title}>{fare}</Text>
                  <Text style={styles.muted}>{t('Estimated fare','Tarif estimé','Geschatte prijs')}</Text>
                </View>}
              </View>
              {route(selected)}
              {waiting&&<Text style={styles.muted}>
                {t('The passenger must confirm before the full address and trip controls are available.',
                  'Le passager doit confirmer avant que les adresses complètes et les commandes de course soient disponibles.',
                  'De passagier moet bevestigen voordat de volledige adressen en ritacties beschikbaar zijn.')}
                {!!formatTime(selected.confirm_deadline)&&' '+t('Confirm by: ','À confirmer avant : ','Bevestigen vóór: ')+formatTime(selected.confirm_deadline)}
              </Text>}
              {waiting&&detailStatus==='error'&&<Text accessibilityLiveRegion="polite" style={styles.muted}>
                {t('Could not refresh confirmation. Retrying…','Confirmation non actualisée. Nouvel essai…','Bevestiging niet vernieuwd. Opnieuw proberen…')}
              </Text>}
              {!!currentError&&<Text accessibilityLiveRegion="polite" style={styles.text}>{currentError}</Text>}
            </> : <>
              <Text accessibilityLiveRegion="polite" style={styles.muted}>{detailStatus==='cancelled'
                ? t('The passenger cancelled this Rescue trip.','Le passager a annulé cette course Rescue.','De passagier heeft deze Rescue-rit geannuleerd.')
                : detailStatus==='expired'
                  ? t('The passenger did not confirm in time.','Le passager n’a pas confirmé à temps.','De passagier heeft niet op tijd bevestigd.')
                  : detailStatus==='missing'
                    ? t('This trip is no longer active.','Cette course n’est plus active.','Deze rit is niet meer actief.')
                    : detailStatus==='error'
                      ? t('Could not load the trip.','Impossible de charger la course.','De rit kon niet worden geladen.')
                      : t('Loading trip…','Chargement de la course…','Rit laden…')}</Text>
              {['error','missing'].includes(detailStatus) && button(t('Refresh','Actualiser','Vernieuwen'),retry,true,busy)}
            </>}
          </ScrollView>
          {showNavigation ? <View style={ui.footer}>
            {button(t('Cancel','Annuler','Annuleren'),modalClose,true)}
          </View> : waiting ? <View style={ui.footer}>
            {button(t('Refresh status','Actualiser le statut','Status vernieuwen'),retry,true,busy)}
          </View> : selected&&<View style={[ui.footer,ui.actions]}>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:navDisabled}}
              disabled={navDisabled} onPress={()=>setNavigationId(selectedId)}
              style={[styles.secondary,ui.action,ui.navButton,navDisabled&&ui.disabled]}>
              <OutlineIcon name="navigate" color={foreground} size={17}/>
              <Text style={[styles.secondaryText,ui.actionText]}>{t('Navigate','Naviguer','Navigeren')}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:busy}} disabled={busy}
              onPress={nextAction} style={[styles.primary,ui.action,busy&&ui.disabled]}>
              <Text style={[styles.primaryText,ui.actionText]}>{nextLabel}</Text>
            </TouchableOpacity>
          </View>}
        </View>
      </View>
    </Modal>
  </>
}

const ui = StyleSheet.create({
  resume:{padding:16,gap:10},
  overlay:{flex:1,justifyContent:'flex-end',alignItems:'center',backgroundColor:'#030A14B0'},
  sheet:{width:'100%',maxWidth:620,maxHeight:'88%',paddingBottom:30,borderWidth:1,borderBottomWidth:0},
  handle:{alignSelf:'center',height:4,width:38,borderRadius:2,marginTop:8,marginBottom:6},
  headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:18,gap:10},
  heading:{fontSize:24,flex:1,minWidth:0},
  close:{minWidth:44,minHeight:44,borderRadius:22,borderWidth:1,alignItems:'center',justifyContent:'center'},
  scroller:{flexGrow:0,flexShrink:1},
  content:{paddingHorizontal:18,paddingTop:10,paddingBottom:8,gap:10},
  summary:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10},
  badge:{flexShrink:1,flexDirection:'row',alignItems:'center',gap:6,borderRadius:24,paddingHorizontal:12,paddingVertical:8},
  badgeText:{fontSize:13,fontWeight:'800',flexShrink:1},
  statusDot:{width:7,height:7,borderRadius:4},
  estimate:{alignItems:'flex-end',flexShrink:1},
  route:{borderWidth:1,gap:12},
  stop:{flexDirection:'row',gap:10,alignItems:'flex-start'},
  address:{flex:1,minWidth:0},
  place:{fontSize:16,fontWeight:'700'},
  time:{borderTopWidth:1,paddingTop:9,alignItems:'center'},
  footer:{paddingHorizontal:18,paddingTop:8},
  actions:{flexDirection:'row',gap:10},
  action:{flex:1,minWidth:0,paddingHorizontal:8,minHeight:50},
  navButton:{flexDirection:'row',gap:6},
  actionText:{textAlign:'center',flexShrink:1},
  provider:{flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,minHeight:58},
  providerIcon:{alignItems:'center',justifyContent:'center',width:36,height:36,borderRadius:10},
  disabled:{opacity:.5},
})
