import React, { useEffect, useRef, useState } from 'react'
import { Alert, AppState, Linking, Modal, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { navigationUrl } from './navigationLinks'

const columns = 'id,pickup_address,dropoff_address,ride_datetime,driver_pickup_status,completed_at'
const unfinished = (db, companyId) => db.from('booking_requests').select(columns)
  .eq('company_id', companyId).eq('status', 'accepted').is('completed_at', null)

export function ActiveBookings({ db, companyId, token, selectedId, compact=false, companyHeader, onSelect, onComplete, t, button, styles, apiOrigin }) {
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
  const chooseNavigation = (address, id) => {
    if (!navigationUrl('google',address) || currentId.current !== id || locked.current) return
    const launch = async provider => {
      if (!mounted.current || currentId.current !== id || locked.current) return
      setActionError(null)
      try {
        await Linking.openURL(navigationUrl(provider,address))
      } catch {
        if (mounted.current && currentId.current === id) setActionError({id,text:t(
          'Could not open navigation. Try the other option.',
          'Impossible d’ouvrir la navigation. Essayez l’autre option.',
          'Navigatie kon niet worden geopend. Probeer de andere optie.')})
      }
    }
    Alert.alert(t('Open navigation with','Ouvrir la navigation avec','Open navigatie met'),address,[
      {text:t('Cancel','Annuler','Annuleren'),style:'cancel'},
      {text:'Waze',onPress:()=>launch('waze')},
      {text:'Google Maps',onPress:()=>launch('google')},
    ],{cancelable:true})
  }
  const formatTime = iso => iso ? new Date(iso).toLocaleString() : ''
  const currentError = actionError?.id === selectedId ? actionError.text : null

  const route = row => <View style={[styles.card,ui.route]}>
    <View style={ui.stop}><Text style={[styles.link,ui.dot]}>●</Text><View style={ui.address}>
      <Text style={styles.muted}>{t('Pickup','Départ','Ophalen')}</Text>
      <Text style={[styles.title,ui.place]}>{row.pickup_address || '—'}</Text>
    </View></View>
    <View style={ui.stop}><Text style={[styles.muted,ui.dot]}>◉</Text><View style={ui.address}>
      <Text style={styles.muted}>{t('Destination','Destination','Bestemming')}</Text>
      <Text style={[styles.title,ui.place]}>{row.dropoff_address || '—'}</Text>
    </View></View>
    {!!row.ride_datetime && <Text style={styles.muted}>{formatTime(row.ride_datetime)}</Text>}
  </View>
  if (compact) {
    const row = bookings.find(item=>['ON_THE_WAY','ARRIVED'].includes(item.driver_pickup_status)) || bookings[0]
    if (loadError || !row) return null
    return <View style={[styles.card,ui.resume]}>
      <Text style={styles.link}>{t('Active trip','Course en cours','Actieve rit').toLocaleUpperCase()}</Text>
      <Text numberOfLines={2} style={styles.title}>{row.pickup_address || '—'}</Text>
      <Text numberOfLines={2} style={styles.text}>→  {row.dropoff_address || '—'}</Text>
      {!!row.ride_datetime && <Text style={styles.muted}>{formatTime(row.ride_datetime)}</Text>}
      {button(t('Resume trip','Reprendre la course','Rit hervatten'),()=>onSelect(row.id))}
    </View>
  }
  const stage = arrived ? 2 : underway ? 1 : 0
  const steps = [t('Accepted','Acceptée','Geaccepteerd'),t('On my way','En route','Onderweg'),t('Arrived','Arrivé','Aangekomen'),t('Complete','Terminée','Afgerond')]
  const nextAction = selected && (arrived ? button(t('Complete trip','Terminer la course','Rit afronden'),()=>{
    const id = selected.id
    Alert.alert(t('Complete this trip?','Terminer cette course ?','Deze rit afronden?'),'',[
      {text:t('Cancel','Annuler','Annuleren'),style:'cancel'},
      {text:t('Complete','Terminer','Afronden'),onPress:()=>action('complete_trip',id)},
    ])
  },false,busy)
    : underway ? button(t('I’ve arrived','Je suis arrivé','Ik ben aangekomen'),()=>action('mark_arrived',selected.id),false,busy)
    : button(t('I’m on my way','Je suis en route','Ik ben onderweg'),()=>action('mark_on_way',selected.id),false,busy))
  const navAddress = selected && (arrived ? selected.dropoff_address : selected.pickup_address)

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
        {companyHeader}
        <ScrollView contentContainerStyle={[styles.body,ui.detail]}>
          <View style={styles.line}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('Back to trips','Retour aux courses','Terug naar ritten')}
              disabled={busy} onPress={close} style={ui.back}><Text style={styles.title}>‹</Text></TouchableOpacity>
            <Text style={[styles.title,ui.heading]}>{t('Active trip','Course en cours','Actieve rit')}</Text>
          </View>
          {selected ? <>
            <View style={ui.status}><Text style={styles.link}>{activeStage}</Text></View>
            <View style={ui.steps} accessibilityLabel={activeStage}>
              {steps.map((label,i)=><View key={i} style={ui.step}>
                <View style={[ui.stageDot,i<=stage&&ui.stageDone]}>
                  <Text style={i<=stage?ui.stageCheck:styles.muted}>{i<=stage?'✓':i+1}</Text>
                </View>
                <Text style={[i===stage?styles.link:styles.muted,ui.stageLabel]}>{label}</Text>
              </View>)}
            </View>
            {route(selected)}
          </> : <>
            <Text style={styles.muted}>{detailStatus==='missing'
              ? t('This trip is no longer active.','Cette course n’est plus active.','Deze rit is niet meer actief.')
              : detailStatus==='error'
                ? t('Could not load the trip.','Impossible de charger la course.','De rit kon niet worden geladen.')
                : t('Loading trip…','Chargement de la course…','Rit laden…')}</Text>
            {detailStatus!=='loading' && button(t('Refresh','Actualiser','Vernieuwen'),retry,true,busy)}
          </>}
        </ScrollView>
        {selected&&<View style={ui.actions}>
          {!!currentError && <Text accessibilityLiveRegion="polite" style={styles.text}>{currentError}</Text>}
          {button(arrived?t('Navigate to destination','Itinéraire vers la destination','Naar bestemming navigeren'):t('Navigate to pickup','Itinéraire vers le départ','Naar ophaalpunt navigeren'),
            ()=>chooseNavigation(navAddress,selected.id),true,busy||!navigationUrl('google',navAddress))}
          {nextAction}
        </View>}
      </SafeAreaView>
    </Modal>
  </>
}


const ui = StyleSheet.create({
  resume:{padding:16,gap:10},
  detail:{gap:18},
  back:{minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center'},
  heading:{fontSize:26,flexShrink:1},
  status:{alignSelf:'flex-start',paddingHorizontal:14,paddingVertical:8,borderRadius:18,borderWidth:1,borderColor:'#637287'},
  steps:{flexDirection:'row',justifyContent:'space-between',gap:4},
  step:{flex:1,minWidth:0,gap:6,alignItems:'center'},
  stageDot:{width:34,height:34,borderWidth:1,borderColor:'#637287',borderRadius:18,justifyContent:'center',alignItems:'center'},
  stageDone:{backgroundColor:'#FFCC00',borderColor:'#FFCC00'},
  stageCheck:{fontWeight:'800',color:'#101827'},
  stageLabel:{fontSize:12,textAlign:'center'},
  route:{padding:16,gap:16},
  stop:{flexDirection:'row',gap:12},
  dot:{fontSize:19,width:22,textAlign:'center'},
  address:{flex:1,minWidth:0,gap:4},
  place:{fontSize:17},
  actions:{paddingHorizontal:16,paddingTop:10,paddingBottom:24,gap:10},
})
