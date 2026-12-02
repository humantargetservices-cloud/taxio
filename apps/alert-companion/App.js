import React, { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  useWindowDimensions,
  Modal,
  ScrollView,
  Share,
  Switch,
  RefreshControl,
  AppState,
  StatusBar,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import * as Linking from 'expo-linking'
import * as SecureStore from 'expo-secure-store'
import { assertSupabaseConfigured } from './src/supabase'
import {
  registerNativeDevice,
  sendNativeTestAlert,
  unregisterNativeDevice,
} from './src/deviceRegistration'
import { TAXIO_API_ORIGIN } from './src/config'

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
  const {height} = useWindowDimensions()
  const [lang, setLang] = useState('EN')
  const [dark, setDark] = useState(true)
  const [tab, setTab] = useState('home')
  const [qr, setQr] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [profile, setProfile] = useState(null)
  const [connected, setConnected] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)
  const [tripData,setTripData]=useState(null)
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
        setStatus('Native trip monitoring is active.')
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
      setQr(false)
      setStatus('Signed out.')
    } finally {
      setBusy(false)
    }
  }


  const name = profile?.name || company?.name || t('Company','Entreprise','Bedrijf')
  const slug = String(profile?.slug || '').trim().toLowerCase().replace(/[^a-z0-9]/g,'')
  const shareUrl = slug ? TAXIO_API_ORIGIN + '/r/' + encodeURIComponent(slug) + '?src=share' : ''
  const qrUrl = slug ? TAXIO_API_ORIGIN + '/r/' + encodeURIComponent(slug) + '?src=qr' : ''
  const logo = /^https:\/\//i.test(profile?.logo_url || '') && !logoFailed ? profile.logo_url : null
  const open = path => Linking.openURL(TAXIO_API_ORIGIN + path).catch(()=>setStatus(t('Could not open link','Impossible d’ouvrir le lien','Link openen mislukt')))
  const button = (label, action, secondary=false, disabled=false) => <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={action} style={[secondary?styles.secondary:styles.primary,disabled&&{opacity:.5}]}><Text style={secondary?styles.secondaryText:styles.primaryText}>{label}</Text></TouchableOpacity>
  const header = <View style={styles.header}>{session && logo ? <Image source={{uri:logo}} style={styles.headerLogo} onError={()=>setLogoFailed(true)}/> : !session ? <Image source={{uri:TAXIO_API_ORIGIN+'/taxio-logo.png'}} style={styles.headerLogo} resizeMode="contain"/> : null}<Text numberOfLines={1} style={styles.headerName}>{session ? name : 'TAXIO Driver'}</Text><View style={styles.pill}><TouchableOpacity accessibilityLabel={t('Change theme','Changer le thème','Thema wijzigen')} onPress={()=>preference(lang,!dark)} style={styles.small}><Text style={styles.text}>{dark?'☾':'☀'}</Text></TouchableOpacity>{['NL','FR','EN'].map(l=><TouchableOpacity key={l} onPress={()=>preference(l,dark)} style={[styles.small,lang===l&&styles.selected]}><Text style={lang===l?styles.primaryText:styles.muted}>{l}</Text></TouchableOpacity>)}</View></View>
  const identity = <View style={styles.identity}>{logo?<Image source={{uri:logo}} onError={()=>setLogoFailed(true)} style={styles.avatar}/>:<View style={[styles.avatar,styles.initial]}><Text style={styles.title}>{name.slice(0,2).toUpperCase()}</Text></View>}<View style={{flex:1}}><Text style={styles.title}>{t('Welcome','Bienvenue','Welkom')}</Text><Text style={styles.muted}>{name}</Text></View></View>
  const renderTrip = row=><View key={row.id} style={[styles.card,styles.line]}><Text style={styles.metricIcon}>▤</Text><View style={{flex:1}}><Text style={styles.text} numberOfLines={2}>{row.pickup_address||'—'} → {row.dropoff_address||'—'}</Text><Text style={styles.muted}>{new Date(row.completed_at).toLocaleString(lang==='NL'?'nl-BE':lang==='FR'?'fr-BE':'en-GB')}</Text></View><Text style={styles.title}>{fare(row)==null?'—':'€'+fare(row).toFixed(2)}</Text></View>
  const test = async()=>{setBusy(true);try{await sendNativeTestAlert(session.access_token);setStatus(t('Test alert requested','Alerte test demandée','Testmelding aangevraagd'))}catch(e){setStatus(e.message)}finally{setBusy(false)}}
  return <SafeAreaView style={styles.screen}><StatusBar barStyle={dark?'light-content':'dark-content'}/>{header}
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" refreshControl={session?<RefreshControl refreshing={refreshing} onRefresh={refresh}/>:undefined}>
      {!session ? <><View style={[styles.hero,{minHeight:Math.max(210,height*.30)}]}><Image source={{uri:TAXIO_API_ORIGIN+'/taxio-logo.png'}} style={styles.brandLogo} resizeMode="contain"/><Text style={styles.brand}>TAXIO <Text style={{color:'#FFCC00'}}>Driver</Text></Text><Text style={styles.tagline}>{t('Receive trip requests and manage rides','Recevez et gérez vos courses','Ontvang en beheer ritten')}</Text></View><View style={styles.loginForm}>
      <View style={styles.field}><Text style={styles.fieldIcon}>✉</Text><TextInput autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholderTextColor={styles.muted.color} placeholder="Email" value={email} onChangeText={setEmail} style={styles.fieldInput}/></View>
      <View style={styles.field}><Text style={styles.fieldIcon}>⚿</Text><TextInput autoCapitalize="none" secureTextEntry={!showPassword} placeholderTextColor={styles.muted.color} placeholder={t('Password','Mot de passe','Wachtwoord')} value={password} onChangeText={setPassword} style={styles.fieldInput}/><TouchableOpacity accessibilityLabel={showPassword?'Hide password':'Show password'} onPress={()=>setShowPassword(v=>!v)} style={{padding:8}}><Text style={styles.fieldIcon}>{showPassword?'◉':'◎'}</Text></TouchableOpacity></View>
      {button(t('Log in','Connexion','Inloggen'),login,false,busy)}
      {button(t('Register your company','Inscrire votre entreprise','Registreer uw bedrijf'),()=>open('/register'),true)}
      </View></>:<>{identity}
      {tab==='home'&&<><View style={styles.card}><View style={styles.line}><View style={{flex:1}}><Text style={styles.title}>{availability==='available'?t('● Online','● En ligne','● Online'):availability==='busy'?t('Busy','Occupé','Bezet'):availability==='offline'?t('Offline','Hors ligne','Offline'):t('Loading availability','Chargement','Laden')}</Text><Text style={styles.muted}>{connected?t('Alerts connected','Alertes connectées','Meldingen verbonden'):t('Alerts not connected','Alertes non connectées','Meldingen niet verbonden')}</Text></View><Switch accessibilityLabel={t('Company availability','Disponibilité','Beschikbaarheid')} value={availability==='available'} disabled={!availability||changingAvailability} onValueChange={changeAvailability} trackColor={{true:'#FFCC00'}} thumbColor="#FFFFFF"/></View></View>
      <View style={styles.metrics}>{[[t('Today’s trips','Courses du jour','Ritten vandaag'),tripData?.todayCount,'▤'],[t('Est. trip value','Valeur estimée','Geschatte ritwaarde'),tripData?.totalLabel,'€'],['Rescue',tripData?.rescueCount,'↔']].map(([label,value,icon])=><View key={label} style={[styles.card,styles.metric]}><Text style={styles.metricIcon}>{icon}</Text><Text style={styles.muted}>{label}</Text><Text style={styles.title}>{value??'—'}</Text></View>)}</View>
      <View style={styles.line}><View style={{flex:1}}>{button(t('Share QR','Partager QR','QR delen'),()=>setQr(true),false,!slug)}</View><View style={{flex:1}}>{button(availability==='available'?t('Go offline','Se déconnecter','Offline gaan'):t('Go online','Se connecter','Online gaan'),changeAvailability,true,!availability||changingAvailability)}</View></View>
      <View style={styles.line}><Text style={[styles.title,{flex:1}]}>{t('Today’s activity','Activité du jour','Activiteit vandaag')}</Text><TouchableOpacity onPress={()=>setTab('trips')}><Text style={styles.link}>{t('View all ›','Voir tout ›','Alles ›')}</Text></TouchableOpacity></View>
      {tripData?.today?.length ? renderTrip(tripData.today[0]) : <View style={styles.card}><Text style={styles.muted}>{tripData?t('No completed trips today','Aucune course terminée aujourd’hui','Geen afgeronde ritten vandaag'):t('Loading trips…','Chargement…','Ritten laden…')}</Text></View>}</>}
      {tab==='trips'&&<><Text style={styles.title}>{t('Completed trips','Courses terminées','Afgeronde ritten')}</Text>{tripData?.trips?.length?tripData.trips.map(renderTrip):<View style={styles.card}><Text style={styles.muted}>{tripData?t('No completed trips found','Aucune course terminée','Geen afgeronde ritten'):t('Loading trips…','Chargement…','Ritten laden…')}</Text></View>}{button(t('Open company dashboard','Ouvrir le tableau de bord','Open bedrijfsdashboard'),()=>open('/dashboard/company'),true)}</>}
            {tab==='settings'&&<View style={styles.card}><Text style={styles.title}>{t('Settings','Paramètres','Instellingen')}</Text>{button(t('Test notifications','Tester les alertes','Meldingen testen'),test,true,busy||!connected)}{button(t('Company information','Informations entreprise','Bedrijfsinformatie'),()=>open('/dashboard/company'),true)}{button(t('Support','Assistance','Ondersteuning'),()=>Linking.openURL('mailto:support@taxio.be').catch(()=>{}),true)}{button(t('Log out','Déconnexion','Uitloggen'),logout,true,busy)}</View>}
      </>}
      {dataError&&session&&<Text style={styles.muted}>{dataError}</Text>}{busy&&<ActivityIndicator color="#FFC107"/>}{status&&<Text style={styles.muted}>{status}</Text>}
    </ScrollView>
    {session&&<View style={styles.nav}>{[['home',t('Home','Accueil','Home')],['trips',t('Trips','Courses','Ritten')],['settings',t('Settings','Paramètres','Instellingen')]].map(([id,label])=><TouchableOpacity key={id} onPress={()=>setTab(id)} style={styles.navItem}><Text style={[styles.navIcon,{color:tab===id?(dark?'#FFCC00':'#946300'):styles.text.color}]}>{({home:'⌂',trips:'▤',settings:'⚙'})[id]}</Text><Text style={[styles.text,tab===id&&{color:dark?'#FFCC00':'#946300',fontWeight:'800'}]}>{label}</Text></TouchableOpacity>)}</View>}
    <Modal visible={qr&&!!qrUrl&&!!session} transparent animationType="fade" onRequestClose={()=>setQr(false)}><View style={styles.overlay}><View style={styles.card}><Text style={styles.title}>{t('Share your booking page','Partager votre page','Deel uw boekingspagina')}</Text><Text style={styles.text}>{name}</Text><Image accessibilityLabel="Booking QR" style={styles.qr} source={{uri:'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data='+encodeURIComponent(qrUrl)}}/><Text selectable style={styles.muted}>{shareUrl}</Text>{button(t('Share link','Partager le lien','Link delen'),()=>Share.share({message:shareUrl}).catch(()=>{}))}{button(t('Close','Fermer','Sluiten'),()=>setQr(false),true)}</View></View></Modal>
  </SafeAreaView>
}

function makeStyles(dark) {
 const bg=dark?'#0B1323':'#F5F6F8', surface=dark?'#1E293B':'#FFFFFF', text=dark?'#FFFFFF':'#172033', muted=dark?'#AAB5C6':'#526174', border=dark?'#334155':'#D4DAE4'
 return StyleSheet.create({
 screen:{flex:1,backgroundColor:bg},line:{flexDirection:'row',alignItems:'center',gap:10},metric:{flex:1,padding:10,gap:6,minHeight:116},metricIcon:{fontSize:21,color:text},link:{color:dark?'#FFCC00':'#946300',fontWeight:'700'},headerLogo:{width:24,height:24,borderRadius:5},brandLogo:{width:74,height:74},tagline:{color:text,fontSize:15,textAlign:'center',maxWidth:250,lineHeight:21},loginForm:{gap:14,paddingHorizontal:4},field:{flexDirection:'row',alignItems:'center',backgroundColor:surface,borderWidth:1,borderColor:border,borderRadius:10,paddingHorizontal:12,minHeight:52,gap:12},fieldIcon:{color:text,fontSize:20},fieldInput:{flex:1,color:text,fontSize:16,paddingVertical:13},navIcon:{fontSize:23,marginBottom:4},header:{paddingHorizontal:16,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:8},headerName:{flex:1,color:text,fontSize:17,fontWeight:'800'},pill:{flexDirection:'row',alignItems:'center',backgroundColor:surface,borderRadius:24,borderWidth:1,borderColor:border,padding:3},small:{paddingHorizontal:8,paddingVertical:9,borderRadius:18},selected:{backgroundColor:'#FFCC00'},body:{padding:16,gap:16,flexGrow:1},hero:{alignItems:'center',justifyContent:'center',paddingVertical:24,gap:12},brand:{fontSize:32,fontWeight:'900',color:text},card:{backgroundColor:surface,borderWidth:1,borderColor:border,borderRadius:16,padding:14,gap:12},text:{color:text,fontSize:15},title:{color:text,fontSize:18,fontWeight:'800'},muted:{color:muted,fontSize:13,lineHeight:19},input:{backgroundColor:bg,color:text,borderWidth:1,borderColor:border,borderRadius:10,padding:14,fontSize:16},password:{flexDirection:'row',alignItems:'center',gap:10},primary:{backgroundColor:'#FFCC00',borderRadius:10,padding:14,alignItems:'center'},primaryText:{color:'#171C2C',fontWeight:'800'},secondary:{borderWidth:1,borderColor:border,borderRadius:10,padding:14,alignItems:'center'},secondaryText:{color:text,fontWeight:'700'},identity:{flexDirection:'row',gap:12,alignItems:'center'},avatar:{width:52,height:52,borderRadius:14,backgroundColor:surface},initial:{alignItems:'center',justifyContent:'center'},metrics:{flexDirection:'row',gap:6},nav:{flexDirection:'row',backgroundColor:surface,borderTopWidth:1,borderColor:border},navItem:{flex:1,alignItems:'center',paddingVertical:18},overlay:{flex:1,justifyContent:'center',padding:24,backgroundColor:'#0009'},qr:{width:220,height:220,alignSelf:'center',backgroundColor:'#fff',borderRadius:8}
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
    db.from('rescue_opportunities').select('id,status,created_at,expires_at,rescue_request_id,rescue:rescue_requests(id,status,accepted_by_company_id,passenger_confirm_status,booking_request_id)').eq('company_id',id).order('created_at',{ascending:false})
  ])
  if(p.error||b.error||o.error)throw p.error||b.error||o.error
  const opportunities=o.data||[]
  const transferred=new Set(opportunities.filter(x=>x.status==='ACCEPTED'&&x.rescue?.status==='ACCEPTED'&&x.rescue?.passenger_confirm_status==='CONFIRMED'&&x.rescue?.accepted_by_company_id&&x.rescue.accepted_by_company_id!==id).map(x=>x.rescue.booking_request_id))
  const trips=(b.data||[]).filter(x=>!transferred.has(x.id))
  const winners=opportunities.filter(x=>x.status==='ACCEPTED'&&x.rescue?.status==='ACCEPTED'&&x.rescue?.accepted_by_company_id===id&&x.rescue?.passenger_confirm_status==='CONFIRMED')
  const seen=new Set(trips.map(x=>x.id))
  const rescued=await Promise.all(winners.map(async x=>{
    try{
      const res=await fetch(TAXIO_API_ORIGIN+'/api/rescue',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'winner_details',rescueRequestId:x.rescue_request_id})})
      const data=await res.json()
      if(res.ok&&data.ok)return {ok:true,booking:data.booking}
    }catch{}
    return {ok:false}
  }))
  for(const result of rescued){const row=result.booking;if(result.ok&&row?.id&&row.completed_at&&!seen.has(row.id)){seen.add(row.id);trips.push(row)}}
  trips.sort((a,b)=>new Date(b.completed_at)-new Date(a.completed_at))
  const today=trips.filter(x=>belgianDay(x.completed_at)===belgianDay(Date.now()))
  const complete=rescued.every(x=>x.ok)&&today.every(x=>fare(x)!=null)
  return {profile:p.data,trips:trips.slice(0,20),today,todayCount:rescued.every(x=>x.ok)?today.length:null,totalLabel:complete?'€'+today.reduce((n,x)=>n+fare(x),0).toFixed(2):null,rescueCount:opportunities.filter(x=>belgianDay(x.created_at)===belgianDay(Date.now())).length}
}
