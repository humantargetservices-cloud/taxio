import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  Switch,
  RefreshControl,
  AppState,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Linking from 'expo-linking'
import * as SecureStore from 'expo-secure-store'
import { assertSupabaseConfigured } from './src/supabase'
import {
  getBackgroundAlertsEnabled,
  getTripOverlayEnabled,
  openTripAlertSettings,
  setTripOverlayEnabled,
  registerNativeDevice,
  setBackgroundAlertsEnabled,
  sendNativeTestAlert,
  silenceNativeOffer,
  unregisterNativeDevice,
} from './src/deviceRegistration'
import { TAXIO_API_ORIGIN } from './src/config'
import { ActiveBookings } from './src/ActiveBookings'
import { LoginScreen } from './src/LoginScreen'
import { OutlineIcon } from './src/OutlineIcon'
import { MyBookingPage } from './src/MyBookingPage'
import { companyBookingLinks } from './src/bookingQr.mjs'
import { cleanRescueFare, confirmedRescueTrip, fetchRescueDetails, previewTrip, rescueOpportunity } from './src/rescueTrips.mjs'

export default function App() {
  const supabase = useMemo(() => {
    try { return assertSupabaseConfigured() } catch { return null }
  }, [])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [session, setSession] = useState(null)
  const [company, setCompany] = useState(null)
  const [status, setStatus] = useState('Checking TAXIO connection…')
  const [busy, setBusy] = useState(true)
  const [lang, setLang] = useState('EN')
  const [dark, setDark] = useState(true)
  const [tab, setTab] = useState('home')
  const [profile, setProfile] = useState(null)
  const [connected, setConnected] = useState(false)
  const [backgroundAlerts,setBackgroundAlerts]=useState(null)
  const [tripOverlay,setTripOverlay]=useState(false)
  const offeredOverlaySetup=useRef(false)
  const [changingBackgroundAlerts,setChangingBackgroundAlerts]=useState(false)
  const [logoFailed, setLogoFailed] = useState(false)
  const [incoming,setIncoming]=useState(null)
  const [clock,setClock]=useState(Date.now())
  const [decisionBusy,setDecisionBusy]=useState(false)
  const decisionLock=useRef(false)
  const [dismissed,setDismissed]=useState(null)
  const [decisionError,setDecisionError]=useState('')
  const [tripData,setTripData]=useState(null)
  const [acceptedBooking,setAcceptedBooking]=useState(null)
  const [dataError,setDataError]=useState('')
  const [refreshing,setRefreshing]=useState(false)
  const [changingAvailability,setChangingAvailability]=useState(false)
  const t = (en,fr,nl) => ({EN:en,FR:fr,NL:nl}[lang])
  const styles = useMemo(() => makeStyles(dark), [dark])
  useEffect(() => { SecureStore.getItemAsync('taxio-driver-ui').then(raw => { if (!raw) return; try { const p=JSON.parse(raw); if (['EN','FR','NL'].includes(p.lang)) setLang(p.lang); if (typeof p.dark==='boolean') setDark(p.dark) } catch {} }).catch(()=>{}) }, [])
  const preference = (l,d) => { setLang(l); setDark(d); SecureStore.setItemAsync('taxio-driver-ui',JSON.stringify({lang:l,dark:d})).catch(()=>{}) }
  useEffect(() => { setProfile(null); setTripData(null); setLogoFailed(false); setDataError('') },[company?.id,session?.user?.id])
  useEffect(() => {
    if (!company?.id || !session?.access_token || !supabase) return
    let live=true, running=false
    const load=async()=>{
      if(running)return
      running=true
      try {
        const snapshot=await loadCompanyData(supabase,company.id,session.access_token)
        if(live){setProfile(snapshot.profile);setTripData(snapshot);setDataError('')}
      }catch(e){if(live)setDataError(e.message||'Unable to load company data')}
      finally{running=false;if(live)setRefreshing(false)}
    }
    load()
    const timer=setInterval(()=>{if(AppState.currentState==='active')load()},30000)
    const sub=AppState.addEventListener('change',state=>{if(state==='active')load()})
    return()=>{live=false;clearInterval(timer);sub.remove()}
  },[company?.id,session?.access_token,supabase])
  const refresh=async()=>{
    if(!company?.id||!session?.access_token)return
    const id=company.id
    setRefreshing(true)
    try{
      const snapshot=await loadCompanyData(supabase,id,session.access_token)
      const current=await supabase.auth.getSession()
      if(current.data?.session?.user?.id===session.user.id){setProfile(snapshot.profile);setTripData(snapshot);setDataError('')}
    }catch(e){setDataError(e.message)}finally{setRefreshing(false)}
  }
  useEffect(()=>{
    setIncoming(null);setDismissed(null);setDecisionError('');setAcceptedBooking(null)
  },[company?.id,session?.user?.id])
  useEffect(()=>{
    if(!company?.id||!session?.access_token||!supabase)return
    let live=true,running=false
    const poll=async()=>{
      if(running||AppState.currentState!=='active')return
      running=true
      try{
        const now=new Date().toISOString()
        const [b,o]=await Promise.all([
          supabase.from('booking_requests').select('id,pickup_address,dropoff_address,estimated_price_eur,price_currency,ride_datetime,decision_deadline_at').eq('company_id',company.id).eq('status','new').gt('decision_deadline_at',now).order('decision_deadline_at').limit(1),
          supabase.from('rescue_opportunities').select('id,rescue_request_id,expires_at,rescue:rescue_requests(id,status,preview_pickup_label,preview_dropoff_label,preview_ride_datetime,preview_estimated_price)').eq('company_id',company.id).eq('status','OFFERED').gt('expires_at',now).order('expires_at').limit(5)
        ])
        if(b.error||o.error)throw b.error||o.error
        const direct=(b.data||[]).map(x=>({key:'b:'+x.id,id:x.id,kind:'booking',deadline:Date.parse(x.decision_deadline_at),pickup:x.pickup_address,dropoff:x.dropoff_address,when:x.ride_datetime,price:fare(x)==null?'—':'€'+fare(x).toFixed(2)}))
        const rescue=(o.data||[]).filter(x=>x.rescue?.status==='OPEN').map(x=>({key:'r:'+x.id,id:x.rescue_request_id,kind:'rescue',deadline:Date.parse(x.expires_at),pickup:x.rescue.preview_pickup_label,dropoff:x.rescue.preview_dropoff_label,when:x.rescue.preview_ride_datetime,price:cleanRescueFare(x.rescue.preview_estimated_price)||'—'}))
        const next=[...direct,...rescue].filter(x=>x.key!==dismissed&&x.deadline>Date.now()).sort((a,b)=>a.deadline-b.deadline)[0]||null
        if(live){setIncoming(next);setClock(Date.now())}
      }catch(e){if(live)setDecisionError(e.message||'Trip refresh failed')}
      finally{running=false}
    }
    poll()
    const timer=setInterval(poll,2500)
    const sub=AppState.addEventListener('change',state=>{if(state==='active')poll()})
    return()=>{live=false;clearInterval(timer);sub.remove()}
  },[company?.id,session?.access_token,supabase,dismissed])
  const incomingDeadline=incoming?.deadline
  useEffect(()=>{
    if(!incomingDeadline)return
    let timer
    const update=()=>{
      const now=Date.now()
      setClock(now)
      if(now>=incomingDeadline){clearInterval(timer);timer=undefined}
    }
    const sync=state=>{
      clearInterval(timer)
      timer=undefined
      if(state!=='active')return
      update()
      if(Date.now()<incomingDeadline)timer=setInterval(update,500)
    }
    sync(AppState.currentState)
    const sub=AppState.addEventListener('change',sync)
    return()=>{clearInterval(timer);sub.remove()}
  },[incomingDeadline])
  const decide=async(accept)=>{
    if(!incoming||decisionLock.current||incoming.deadline<=Date.now())return
    const trip=incoming
    silenceNativeOffer(trip)
    if(!accept&&trip.kind==='rescue'){setDismissed(trip.key);setIncoming(null);return}
    decisionLock.current=true
    setDecisionBusy(true);setDecisionError('')
    try{
      const payload={action:trip.kind==='rescue'?'accept':accept?'accept_booking':'decline',companyId:company.id,...(trip.kind==='rescue'?{rescueRequestId:trip.id}:{bookingRequestId:trip.id})}
      const res=await fetch(TAXIO_API_ORIGIN+'/api/rescue',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(payload)})
      const data=await res.json()
      if(!res.ok||data.ok!==true)throw new Error(data.error||data.code||'Trip action failed')
      setDismissed(trip.key);setIncoming(null)
      if (accept) {
        const rescuePreview=trip.kind==='rescue' ? previewTrip(trip.id,{
          preview_pickup_label:trip.pickup, preview_dropoff_label:trip.dropoff,
          preview_ride_datetime:trip.when, preview_estimated_price:trip.price==='—'?null:trip.price,
          passenger_confirm_deadline_at:data.passenger_confirm_deadline_at,
        }) : null
        setAcceptedBooking({id:rescuePreview?.id || trip.id,companyId:company.id,userId:session.user.id,rescuePreview})
        setTab('trips')
      }
      setStatus(accept?t('Request accepted','Demande acceptée','Aanvraag geaccepteerd'):t('Request declined','Demande refusée','Aanvraag geweigerd'))
      refresh()
    }catch(e){setDecisionError(e.message)}
    finally{decisionLock.current=false;setDecisionBusy(false)}
  }
  const availability=profile?.availability_status||null
  const changeAvailability=async()=>{
    if(!company?.id||!availability||changingAvailability)return
    setChangingAvailability(true)
    const next=availability==='available'?'offline':'available'
    try{
      const {data,error}=await supabase.from('companies').update({availability_status:next}).eq('id',company.id).select('id,name,logo_url,slug,availability_status').single()
      if(error||!data)throw error||new Error('Availability was not updated')
      setProfile(data)
    }catch(e){setDataError(e.message)}finally{setChangingAvailability(false)}
  }

  useEffect(() => {
    if (!supabase) {
      setStatus('Build configuration is missing Supabase public settings.')
      setBusy(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data?.session || null)
      setBusy(false)
    })
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null)
    })
    return () => subscription?.subscription?.unsubscribe()
  }, [supabase])

  useEffect(() => {
    if (!session?.access_token) { setConnected(false); setCompany(null); return }
    let cancelled = false
    setBusy(true)
    setStatus('Connecting native alerts…')
    registerNativeDevice(session.access_token)
      .then((result) => {
        if (cancelled) return
        setCompany(result.company)
        setConnected(true)
        setStatus('Trip alerts set up.')
      })
      .catch((err) => {
        if (cancelled) return
        setConnected(false)
        setStatus(err?.message || 'Could not enable native alerts.')
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => { cancelled = true }
  }, [session?.access_token])

  useEffect(()=>{
    if(Platform.OS!=='android')return
    let live=true
    Promise.resolve().then(getBackgroundAlertsEnabled)
      .then(enabled=>{if(live)setBackgroundAlerts(enabled)})
      .catch(()=>{})
    return()=>{live=false}
  },[])

  const overlayTitle=t('Trip pop-ups over other apps','Pop-ups de course sur les autres apps','Ritpop-ups boven andere apps')
  const overlayDetail=t(
    'Show a TAXIO offer card over other apps when the phone is unlocked. To enable it, choose TAXIO in Android’s Display over other apps settings.',
    'Afficher une offre TAXIO par-dessus les autres apps quand le téléphone est déverrouillé. Choisissez TAXIO dans les réglages Android de superposition.',
    'Toon een TAXIO-rit boven andere apps wanneer je telefoon ontgrendeld is. Kies TAXIO in Android-instellingen bij Weergeven over andere apps.'
  )
  const changeTripOverlay=async enabled=>{
    try{setTripOverlay(await setTripOverlayEnabled(enabled))}
    catch{Alert.alert(overlayTitle,overlayDetail)}
  }
  useEffect(()=>{
    if(Platform.OS!=='android')return
    let live=true
    const refreshOverlay=()=>Promise.resolve().then(getTripOverlayEnabled)
      .then(enabled=>{if(live)setTripOverlay(enabled)}).catch(()=>{})
    refreshOverlay()
    const sub=AppState.addEventListener('change',state=>{if(state==='active')refreshOverlay()})
    return()=>{live=false;sub.remove()}
  },[])
  useEffect(()=>{
    if(Platform.OS!=='android'||!company?.id||busy||offeredOverlaySetup.current)return
    let live=true
    Promise.all([SecureStore.getItemAsync('taxio-overlay-intro-v1'),getTripOverlayEnabled()]).then(([seen,enabled])=>{
      if(!live||seen||enabled||offeredOverlaySetup.current||AppState.currentState!=='active')return
      offeredOverlaySetup.current=true
      const remember=()=>SecureStore.setItemAsync('taxio-overlay-intro-v1','1').catch(()=>{})
      Alert.alert(overlayTitle,overlayDetail,[
        {text:t('Not now','Plus tard','Niet nu'),style:'cancel',onPress:remember},
        {text:t('Open settings','Ouvrir les réglages','Instellingen openen'),onPress:()=>{remember();changeTripOverlay(true)}},
      ],{cancelable:false})
    }).catch(()=>{})
    return()=>{live=false}
  },[company?.id,busy,lang])

  const changeBackgroundAlerts=async enabled=>{
    setChangingBackgroundAlerts(true)
    try{
      setBackgroundAlerts(await setBackgroundAlertsEnabled(enabled))
    }catch(e){setStatus(e.message)}
    finally{setChangingBackgroundAlerts(false)}
  }

  const login = async () => {
    if (!supabase) return
    setBusy(true)
    setStatus('Signing in…')
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) {
      setStatus(error.message)
      setBusy(false)
      return
    }
    setSession(data.session)
    setPassword('')
  }

  const logout = async () => {
    if (!supabase) return
    setBusy(true)
    try {
      await unregisterNativeDevice(session?.access_token)
      await supabase.auth.signOut()
      setCompany(null)
      setConnected(false)
      setTab('home')
      setStatus('Signed out.')
    } finally {
      setBusy(false)
    }
  }


  const name = (profile?.id === company?.id ? profile?.name : null) || company?.name || t('Company','Entreprise','Bedrijf')
  const bookingLinks = company?.id && profile?.id===company.id ? companyBookingLinks(TAXIO_API_ORIGIN,profile.slug) : null
  const locale=t('en-BE','fr-BE','nl-BE')
  const companyLogo = profile?.id === company?.id ? profile?.logo_url : null
  const logo = /^https:\/\//i.test(companyLogo || '') && !logoFailed ? companyLogo : null
  const open = path => Linking.openURL(TAXIO_API_ORIGIN + path).catch(()=>setStatus(t('Could not open link','Impossible d’ouvrir le lien','Link openen mislukt')))
  const button = (label, action, secondary=false, disabled=false) => <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={action} style={[secondary?styles.secondary:styles.primary,disabled&&{opacity:.5}]}><Text style={secondary?styles.secondaryText:styles.primaryText}>{label}</Text></TouchableOpacity>
  const controls=<View style={styles.pill}>{['EN','FR','NL'].map(l=><TouchableOpacity key={l} onPress={()=>preference(l,dark)} style={[styles.small,lang===l&&styles.selected]}><Text style={lang===l?styles.primaryText:styles.muted}>{l}</Text></TouchableOpacity>)}<TouchableOpacity accessibilityLabel={t('Change theme','Changer le thème','Thema wijzigen')} onPress={()=>preference(lang,!dark)} style={styles.small}><OutlineIcon name={dark?'moon':'sun'} color={styles.text.color} size={16}/></TouchableOpacity></View>
  const header = <View style={[styles.header,!session&&{justifyContent:'flex-end'}]}>{session&&<>{logo?<Image source={{uri:logo}} onError={()=>setLogoFailed(true)} style={styles.headerLogo}/>:<View style={styles.companyPlaceholder}><OutlineIcon name="company" size={17} color={styles.text.color}/></View>}<Text numberOfLines={1} style={styles.headerName}>{name}</Text>{controls}</>}</View>
  const renderTrip = row => {
    const estimate=fare(row)
    if (tab==='home') return <View key={row.id} style={[styles.card,styles.line]}>
      <OutlineIcon name="tripLog" color={styles.muted.color}/>
      <View style={styles.flex}><Text style={styles.text} numberOfLines={2}>{row.pickup_address||'—'} → {row.dropoff_address||'—'}</Text>
        <Text style={styles.muted}>{new Date(row.completed_at).toLocaleString(locale)}</Text></View>
      <Text style={styles.title}>{estimate==null?'—':'€'+estimate.toFixed(2)}</Text>
    </View>
    return <View key={row.id} style={[styles.card,styles.historyCard]}>
      <View style={styles.line}>
        <View style={styles.flex}><View style={styles.line}>
          <OutlineIcon name="pickup" color={styles.link.color} size={16}/>
          <Text style={[styles.text,styles.flex,styles.strong]}>{row.pickup_address||'—'}</Text>
        </View></View>
        {estimate!=null&&<Text style={styles.title}>{new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(estimate)}</Text>}
      </View>
      <View style={styles.line}><OutlineIcon name="pin" color={styles.muted.color} size={16}/>
        <Text style={[styles.text,styles.flex]}>{row.dropoff_address||'—'}</Text></View>
      <View style={styles.historyDate}><OutlineIcon name="clock" color={styles.muted.color} size={15}/>
        <Text style={[styles.muted,styles.flex]}>{new Date(row.completed_at).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</Text></View>
    </View>
  }
  const setting=(icon,label,action,detail,control)=>{
    const Content=<>
      <View style={styles.iconTile}><OutlineIcon name={icon} color={icon==='logout'?styles.danger.color:styles.text.color} size={19}/></View>
      <View style={styles.flex}><Text style={[styles.text,styles.strong,icon==='logout'&&styles.danger]}>{label}</Text>{detail&&<Text style={styles.muted}>{detail}</Text>}</View>
      {control||(action&&<OutlineIcon name="chevron" color={styles.muted.color} size={16}/>)}
    </>
    return action ? <TouchableOpacity accessibilityRole="button" onPress={action} style={styles.settingRow}>{Content}</TouchableOpacity>
      : <View style={styles.settingRow}>{Content}</View>
  }
  const test = async()=>{setBusy(true);try{await sendNativeTestAlert(session.access_token);setStatus(t('Test alert requested','Alerte test demandée','Testmelding aangevraagd'))}catch(e){setStatus(e.message)}finally{setBusy(false)}}
  if (!session) return <LoginScreen t={t} email={email} setEmail={setEmail}
    password={password} setPassword={setPassword} status={status} busy={busy}
    onLogin={login} onRegister={()=>open('/register')}/>
  const selectedBooking=acceptedBooking?.companyId===company?.id&&acceptedBooking?.userId===session?.user?.id ? acceptedBooking : null
  const bookingView = compact => company?.id&&session?.user?.id&&<ActiveBookings
    key={company.id+':'+session.user.id}
    db={supabase} companyId={company.id} token={session.access_token}
    selectedId={compact ? null : (selectedBooking?.id ?? null)} rescuePreview={compact?null:selectedBooking?.rescuePreview}
    rescueTrips={tripData?.profile?.id===company.id?tripData.rescueTrips:undefined}
    compact={compact} dark={dark} locale={locale}
    onSelect={id=>{setAcceptedBooking(id?{id,companyId:company.id,userId:session.user.id}:null);if(id)setTab('trips')}}
    onComplete={refresh} t={t} button={button} styles={styles} apiOrigin={TAXIO_API_ORIGIN}/>
  return <SafeAreaView edges={['top','left','right']} style={styles.screen}><StatusBar barStyle={dark?'light-content':'dark-content'}/>{header}
    {/* Each tab starts with its own scroll position instead of inheriting the last tab's offset. */}
    <ScrollView key={tab} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh}/>}>
      {tab==='home'&&<><View style={styles.card}><View style={styles.line}><View style={{flex:1}}><Text style={styles.title}>{availability==='available'&&<Text style={styles.link}>● </Text>}{availability==='available'?t('Online','En ligne','Online'):availability==='busy'?t('Busy','Occupé','Bezet'):availability==='offline'?t('Offline','Hors ligne','Offline'):t('Loading availability','Chargement','Laden')}</Text><Text style={styles.muted}>{connected&&backgroundAlerts===false?t('Background alerts paused on this phone','Alertes en arrière-plan en pause sur ce téléphone','Achtergrondmeldingen gepauzeerd op deze telefoon'):connected&&availability==='available'?t('Ready to receive trip requests','Prêt à recevoir les courses','Klaar voor ritaanvragen'):connected?t('Alerts connected','Alertes connectées','Meldingen verbonden'):t('Alerts not connected','Alertes non connectées','Meldingen niet verbonden')}</Text></View><Switch accessibilityLabel={t('Company availability','Disponibilité','Beschikbaarheid')} value={availability==='available'} disabled={!availability||changingAvailability} onValueChange={changeAvailability} trackColor={{true:'#FFCC00'}} thumbColor="#FFFFFF"/></View></View>
      {bookingView(true)}
      <View style={styles.metrics}>{[[t('Today’s trips','Courses du jour','Ritten vandaag'),tripData?.todayCount,'tripLog'],[t('Est. trip value','Valeur estimée','Geschatte ritwaarde'),tripData?.totalLabel,'fare'],[t('Rescue requests','Demandes Rescue','Rescue-aanvragen'),tripData?.rescueCount,'rescue']].map(([label,value,icon])=><View key={label} style={[styles.card,styles.metric]}><OutlineIcon name={icon} color={icon==='rescue'?styles.link.color:styles.muted.color} size={20}/><Text style={styles.muted}>{label}</Text><Text style={[styles.title,icon==='rescue'&&styles.link]}>{value??'—'}</Text></View>)}</View>
      <View style={styles.line}><View style={{flex:1}}>{button(t('Share QR','Partager QR','QR delen'),()=>setTab('mypage'),false,!bookingLinks)}</View><View style={{flex:1}}>{button(availability==='available'?t('Go offline','Se déconnecter','Offline gaan'):t('Go online','Se connecter','Online gaan'),changeAvailability,true,!availability||changingAvailability)}</View></View>
      <View style={styles.line}><Text style={[styles.title,{flex:1}]}>{t('Today’s activity','Activité du jour','Activiteit vandaag')}</Text><TouchableOpacity onPress={()=>setTab('trips')}><Text style={styles.link}>{t('View all ›','Voir tout ›','Alles ›')}</Text></TouchableOpacity></View>
      {tripData?.today?.length ? renderTrip(tripData.today[0]) : <View style={styles.card}><Text style={styles.muted}>{tripData?t('No completed trips today','Aucune course terminée aujourd’hui','Geen afgeronde ritten vandaag'):t('Loading trips…','Chargement…','Ritten laden…')}</Text></View>}</>}
      {tab==='trips'&&<>
        <Text accessibilityRole="header" style={[styles.title,styles.pageTitle]}>{t('Trips','Courses','Ritten')}</Text>
        {bookingView(false)}
        <Text style={styles.title}>{t('Completed trips','Courses terminées','Afgeronde ritten')}</Text>
        {tripData?.trips?.length?tripData.trips.map(renderTrip):<View style={[styles.card,styles.empty]}>
          <OutlineIcon name="tripLog" color={styles.muted.color} size={25}/>
          <Text style={styles.muted}>{tripData?t('No completed trips found','Aucune course terminée','Geen afgeronde ritten'):t('Loading trips…','Chargement…','Ritten laden…')}</Text>
        </View>}
        {button(t('Open company dashboard','Ouvrir le tableau de bord','Open bedrijfsdashboard'),()=>open('/dashboard/company'),true)}
      </>}
      {tab==='mypage'&&<MyBookingPage links={bookingLinks} t={t} styles={styles} dark={dark} loading={!profile&&!dataError&&!!company?.id}/>}
      {tab==='settings'&&<>
        <Text accessibilityRole="header" style={[styles.title,styles.pageTitle]}>{t('Account','Compte','Account')}</Text>
        <View style={[styles.card,styles.accountIdentity]}>
          {logo?<Image source={{uri:logo}} onError={()=>setLogoFailed(true)} style={styles.accountLogo}/>:<View style={[styles.iconTile,styles.accountLogo]}><OutlineIcon name="company" size={23} color={styles.link.color}/></View>}
          <View style={styles.flex}><Text style={styles.title}>{name}</Text><Text style={styles.muted}>{t('Company account','Compte entreprise','Bedrijfsaccount')}</Text></View>
        </View>
        <Text style={styles.section}>{t('Preferences','Préférences','Voorkeuren')}</Text>
        <View style={styles.settingsCard}>
          {setting('language',t('Language','Langue','Taal'),null,null,<View style={styles.pill}>{['EN','FR','NL'].map(l=><TouchableOpacity key={l} accessibilityRole="button" accessibilityState={{selected:lang===l}} onPress={()=>preference(l,dark)} style={[styles.small,lang===l&&styles.selected]}><Text style={lang===l?styles.primaryText:styles.muted}>{l}</Text></TouchableOpacity>)}</View>)}
          {setting('moon',t('Dark mode','Mode sombre','Donkere modus'),null,null,<Switch accessibilityLabel={t('Dark mode','Mode sombre','Donkere modus')} value={dark} onValueChange={v=>preference(lang,v)} trackColor={{true:'#FFCC00'}} thumbColor="#fff"/>)}
          {Platform.OS==='android'&&setting('bell',t('Background trip alerts','Alertes de course en arrière-plan','Ritmeldingen op de achtergrond'),null,t('Switch off when off duty. No alerts while this phone is locked or the app is in the background.','À désactiver hors service. Aucune alerte si ce téléphone est verrouillé ou si l’application est en arrière-plan.','Schakel uit buiten dienst. Geen meldingen als deze telefoon vergrendeld is of de app op de achtergrond staat.'),<Switch accessibilityLabel={t('Background trip alerts','Alertes de course en arrière-plan','Ritmeldingen op de achtergrond')} value={backgroundAlerts===true} disabled={busy||!connected||backgroundAlerts===null||changingBackgroundAlerts} onValueChange={changeBackgroundAlerts} trackColor={{true:'#FFCC00'}} thumbColor="#fff"/>)}
          {Platform.OS==='android'&&setting('bell',overlayTitle,null,t('Optional. The normal notification still works when off.','Facultatif. La notification normale reste active.','Optioneel. De gewone melding blijft werken.'),<Switch accessibilityLabel={overlayTitle} value={tripOverlay} onValueChange={changeTripOverlay} trackColor={{true:'#FFCC00'}} thumbColor="#fff"/>)}
          {Platform.OS==='android'&&setting('bell',t('Trip alert settings','Réglages des alertes','Instellingen voor ritmeldingen'),
            ()=>Promise.resolve().then(openTripAlertSettings).catch(()=>Alert.alert(t('Open Android Settings','Ouvrez les paramètres Android','Open Android-instellingen'),t('Go to Notifications for TAXIO Driver.','Ouvrez les notifications de TAXIO Driver.','Ga naar Meldingen voor TAXIO Driver.'))),
            t('Adjust sound and vibration, or allow trip alerts through Do Not Disturb in Android.','Réglez le son et les vibrations, ou autorisez les alertes dans le mode Ne pas déranger d’Android.','Pas geluid en trillen aan of sta ritmeldingen toe in Android bij Niet storen.'))}
          {setting('bell',t('Notifications','Notifications','Meldingen'),busy||!connected||backgroundAlerts===false?null:test,t('Test trip notifications','Tester les alertes','Test ritmeldingen'))}
        </View>
        <Text style={styles.section}>{t('Company and support','Entreprise et assistance','Bedrijf en ondersteuning')}</Text>
        <View style={styles.settingsCard}>
          {setting('company',t('Company information','Informations entreprise','Bedrijfsinformatie'),()=>open('/dashboard/company'))}
          {setting('support',t('Contact support','Contacter l’assistance','Contact met support'),()=>Linking.openURL('mailto:support@taxio.be').catch(()=>{}))}
          {setting('privacy',t('Privacy policy','Politique de confidentialité','Privacybeleid'),()=>open('/privacy'))}
          {setting('privacy',t('Request account deletion','Demander la suppression du compte','Accountverwijdering aanvragen'),
            ()=>Linking.openURL('mailto:info@taxio.be?subject='+encodeURIComponent(t('TAXIO Driver account deletion','Suppression du compte TAXIO Driver','TAXIO Driver-account verwijderen')))
              .catch(()=>open('/privacy')),
            t('Contact TAXIO about removing your account and data','Contactez TAXIO pour supprimer votre compte et vos données','Neem contact op met TAXIO om uw account en gegevens te verwijderen'))}
          {setting('info',t('Company terms','Conditions entreprise','Bedrijfsvoorwaarden'),()=>open('/company-terms'))}
          {setting('logout',t('Log out','Déconnexion','Uitloggen'),busy?null:logout)}
        </View>
      </>}
      {dataError&&session&&<Text style={styles.muted}>{dataError}</Text>}{busy&&<ActivityIndicator color="#FFC107"/>}{status&&(!session||!connected||tab==='settings')&&<Text style={styles.muted}>{status}</Text>}{decisionError&&session&&<Text style={styles.muted}>{decisionError}</Text>}
    </ScrollView>
    {session&&<SafeAreaView edges={['bottom']} style={styles.nav}>{[['home',t('Home','Accueil','Home')],['trips',t('Trips','Courses','Ritten')],['mypage',t('My page','Ma page','Mijn pagina')],['settings',t('Account','Compte','Account')]].map(([id,label])=><TouchableOpacity key={id} onPress={()=>setTab(id)} accessibilityRole="tab" accessibilityState={{selected:tab===id}} style={styles.navItem}><OutlineIcon name={id} size={21} color={tab===id?styles.link.color:styles.muted.color}/><Text style={[styles.navLabel,tab===id&&{color:dark?'#FFCC00':'#946300',fontWeight:'800'}]}>{label}</Text></TouchableOpacity>)}</SafeAreaView>}
    <Modal visible={!!session&&!!incoming&&incoming.key!==dismissed&&incoming.deadline>clock} transparent animationType="slide" onRequestClose={()=>{}}><View style={styles.tripOverlay}><View style={styles.tripSheet}><View style={styles.tripBanner}><View style={{width:32,height:4,borderRadius:4,backgroundColor:'#fff'}}/><Text style={[styles.primaryText,{fontSize:20}]}>{t('Incoming trip','Course entrante','Nieuwe rit')}</Text></View><View style={styles.tripInner}><View style={styles.line}><Text style={[styles.title,{flex:1}]}>{incoming?.kind==='rescue'?'Rescue':t('New booking','Nouvelle réservation','Nieuwe boeking')}</Text><View style={styles.timer}><Text style={styles.primaryText}>{String(Math.floor(Math.max(0,Math.ceil(((incoming?.deadline||0)-clock)/1000))/60)).padStart(2,'0')}:{String(Math.max(0,Math.ceil(((incoming?.deadline||0)-clock)/1000))%60).padStart(2,'0')}</Text></View></View><View style={styles.routeCard}><View style={styles.line}><OutlineIcon name="pickup" color={styles.link.color} size={19}/><View style={{flex:1}}><Text style={styles.muted}>{t('Pickup','Départ','Ophalen')}</Text><Text style={styles.text}>{incoming?.pickup||'—'}</Text></View></View><View style={styles.line}><OutlineIcon name="pin" color={dark?'#FFA4A8':'#A83137'} size={19}/><View style={{flex:1}}><Text style={styles.muted}>{t('Destination','Destination','Bestemming')}</Text><Text style={styles.text}>{incoming?.dropoff||'—'}</Text></View></View></View>{incoming?.when&&<Text style={styles.muted}>{new Date(incoming.when).toLocaleString()}</Text>}<View style={styles.line}><Text style={[styles.text,{flex:1}]}>{t('Estimated fare','Tarif estimé','Geschatte prijs')}</Text><Text style={styles.title}>{incoming?.price||'—'}</Text></View>{decisionError&&<Text style={styles.text}>{decisionError}</Text>}<View style={styles.line}><View style={{flex:1}}>{button(incoming?.kind==='rescue'?t('Dismiss','Ignorer','Sluiten'):t('Decline','Refuser','Weigeren'),()=>decide(false),true,decisionBusy)}</View><View style={{flex:1.4}}>{button(t('Accept trip','Accepter','Accepteren'),()=>decide(true),false,decisionBusy)}</View></View></View></View></View></Modal>
  </SafeAreaView>
}

function makeStyles(dark) {
 const bg=dark?'#0B1323':'#F5F6F8', surface=dark?'#1E293B':'#FFFFFF', text=dark?'#FFFFFF':'#172033', muted=dark?'#AAB5C6':'#526174', border=dark?'#334155':'#D4DAE4'
 return StyleSheet.create({
 screen:{flex:1,backgroundColor:bg},tripOverlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#0009'},tripSheet:{backgroundColor:surface,borderTopLeftRadius:24,borderTopRightRadius:24,overflow:'hidden',paddingBottom:24},tripBanner:{backgroundColor:'#FFCC00',padding:18,alignItems:'center',gap:8},tripInner:{padding:16,gap:9},timer:{backgroundColor:'#FFCC00',padding:8,borderRadius:8},line:{flexDirection:'row',alignItems:'center',gap:10},flex:{flex:1,minWidth:0},
 strong:{fontWeight:'700'},pageTitle:{fontSize:25,lineHeight:31,letterSpacing:-.35},section:{color:muted,fontSize:13,fontWeight:'700',marginTop:4},
 historyCard:{padding:14,gap:9},historyDate:{gap:10,flexDirection:'row',alignItems:'center',paddingTop:9,borderTopWidth:1,borderTopColor:border},
 accountIdentity:{flexDirection:'row',alignItems:'center',gap:12,padding:14},
 accountLogo:{width:46,height:46,borderRadius:12},iconTile:{width:35,height:35,borderRadius:9,backgroundColor:bg,alignItems:'center',justifyContent:'center'},
 danger:{color:dark?'#FFA4A8':'#A83137'},empty:{alignItems:'center',padding:20},
 navLabel:{fontSize:12,color:muted,textAlign:'center'},settingsCard:{backgroundColor:surface,borderRadius:12,borderWidth:1,borderColor:border,overflow:'hidden'},settingRow:{flexDirection:'row',alignItems:'center',gap:12,padding:13,minHeight:58,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:border},routeCard:{backgroundColor:bg,borderRadius:12,padding:12,gap:14},metric:{flex:1,padding:10,gap:6,minHeight:112},metricIcon:{fontSize:21,color:text},link:{color:dark?'#FFCC00':'#946300',fontWeight:'700'},headerLogo:{width:28,height:28,borderRadius:7},brandLogo:{width:150,height:150},tagline:{color:text,fontSize:15,textAlign:'center',maxWidth:250,lineHeight:21},loginForm:{gap:14,paddingHorizontal:4},field:{flexDirection:'row',alignItems:'center',backgroundColor:surface,borderWidth:1,borderColor:border,borderRadius:10,paddingHorizontal:12,minHeight:52,gap:12},fieldIcon:{color:text,fontSize:20},fieldInput:{flex:1,color:text,fontSize:16,paddingVertical:13},navIcon:{fontSize:23,marginBottom:4},header:{paddingHorizontal:16,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:8},headerName:{flex:1,color:text,fontSize:17,fontWeight:'800'},pill:{flexDirection:'row',alignItems:'center',backgroundColor:surface,borderRadius:24,borderWidth:1,borderColor:border,padding:3},small:{paddingHorizontal:6,paddingVertical:8,borderRadius:18},selected:{backgroundColor:'#FFCC00'},body:{padding:16,gap:12,flexGrow:1},hero:{alignItems:'center',justifyContent:'center',paddingVertical:24,gap:12},brand:{fontSize:32,fontWeight:'900',color:text},card:{backgroundColor:surface,borderWidth:1,borderColor:border,borderRadius:12,padding:12,gap:8},text:{color:text,fontSize:15},title:{color:text,fontSize:18,fontWeight:'800'},muted:{color:muted,fontSize:13,lineHeight:19},input:{backgroundColor:bg,color:text,borderWidth:1,borderColor:border,borderRadius:10,padding:14,fontSize:16},password:{flexDirection:'row',alignItems:'center',gap:10},primary:{backgroundColor:'#FFCC00',borderRadius:12,padding:14,minHeight:48,alignItems:'center',justifyContent:'center'},primaryText:{color:'#171C2C',fontWeight:'800'},secondary:{borderWidth:1,borderColor:border,borderRadius:12,padding:14,minHeight:48,alignItems:'center',justifyContent:'center'},secondaryText:{color:text,fontWeight:'700'},identity:{flexDirection:'row',gap:12,alignItems:'center'},avatar:{width:44,height:44,borderRadius:14,backgroundColor:surface},initial:{alignItems:'center',justifyContent:'center'},metrics:{flexDirection:'row',gap:6},nav:{paddingBottom:8,flexDirection:'row',backgroundColor:bg,borderTopWidth:1,borderColor:border},companyPlaceholder:{width:28,height:28,borderRadius:7,backgroundColor:surface,alignItems:'center',justifyContent:'center'},navItem:{flex:1,gap:5,alignItems:'center',paddingVertical:12},overlay:{flex:1,justifyContent:'center',padding:24,backgroundColor:'#0009'},qr:{width:220,height:220,alignSelf:'center',backgroundColor:'#fff',borderRadius:8}
 })
}

function fare(row) {
  if(row.estimated_price_eur==null||row.estimated_price_eur==='')return null
  if(row.price_currency&&String(row.price_currency).toUpperCase()!=='EUR')return null
  const n=Number(row.estimated_price_eur)
  return Number.isFinite(n)&&n>=0?n:null
}
function belgianDay(value) {
  const d=new Date(value)
  if(!Number.isFinite(d.getTime()))return ''
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Brussels',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d)
  return parts.filter(p=>['year','month','day'].includes(p.type)).map(p=>p.value).join('-')
}
async function loadCompanyData(db,id,token) {
  const [p,b,o]=await Promise.all([
    db.from('companies').select('id,name,logo_url,slug,availability_status').eq('id',id).eq('status','approved').single(),
    db.from('booking_requests').select('id,status,completed_at,pickup_address,dropoff_address,estimated_price_eur,price_currency').eq('company_id',id).eq('status','accepted').not('completed_at','is',null).order('completed_at',{ascending:false}),
    db.from('rescue_opportunities').select('id,status,created_at,expires_at,rescue_request_id,rescue:rescue_requests(id,status,accepted_by_company_id,passenger_confirm_status,booking_request_id,passenger_confirm_deadline_at,preview_pickup_label,preview_dropoff_label,preview_ride_datetime,preview_estimated_price)').eq('company_id',id).order('created_at',{ascending:false})
  ])
  if(p.error||b.error||o.error)throw p.error||b.error||o.error
  const opportunities=o.data||[]
  const transferred=new Set(opportunities.filter(x=>x.status==='ACCEPTED'&&x.rescue?.status==='ACCEPTED'&&x.rescue?.passenger_confirm_status==='CONFIRMED'&&x.rescue?.accepted_by_company_id&&x.rescue.accepted_by_company_id!==id).map(x=>x.rescue.booking_request_id))
  const trips=(b.data||[]).filter(x=>!transferred.has(x.id))
  const rescueEntries=opportunities.map(x=>rescueOpportunity(x,id)).filter(Boolean)
  const rescueTrips=rescueEntries.filter(x=>x.phase==='waiting').map(x=>x.trip)
  const winners=[...new Map(rescueEntries.filter(x=>x.phase==='confirmed').map(x=>[x.id,x])).values()]
  const seen=new Set(trips.map(x=>x.id))
  const rescued=await Promise.all(winners.map(async x=>{
    try {
      const data=await fetchRescueDetails(TAXIO_API_ORIGIN,token,x.id)
      return {ok:!!data?.ok,data,rescueId:x.id}
    } catch { return {ok:false} }
  }))
  for (const result of rescued) {
    const data=result.data
    if (!result.ok || data.rescue_status!=='ACCEPTED' || data.accepted_by_company_id!==id ||
        data.passenger_confirm_status!=='CONFIRMED') continue
    const row=data.booking
    if (row?.id&&row.completed_at&&!seen.has(row.id)) {seen.add(row.id);trips.push(row)}
    const active=confirmedRescueTrip(result.rescueId,data,id)
    if (active) rescueTrips.push(active)
  }
  trips.sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at))
  const today=trips.filter(x=>belgianDay(x.completed_at)===belgianDay(Date.now()))
  const complete=rescued.every(x=>x.ok)&&today.every(x=>fare(x)!=null)
  return {profile:p.data,rescueTrips,trips:trips.slice(0,20),today,todayCount:rescued.every(x=>x.ok)?today.length:null,totalLabel:complete?'€'+today.reduce((n,x)=>n+fare(x),0).toFixed(2):null,rescueCount:opportunities.filter(x=>belgianDay(x.created_at)===belgianDay(Date.now())).length}
}
