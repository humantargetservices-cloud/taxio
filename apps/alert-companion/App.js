import React, { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  useWindowDimensions,
  Modal,
  ScrollView,
  Share,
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
  const t = (en,fr,nl) => ({EN:en,FR:fr,NL:nl}[lang])
  const styles = useMemo(() => makeStyles(dark), [dark])
  useEffect(() => { SecureStore.getItemAsync('taxio-driver-ui').then(raw => { if (!raw) return; try { const p=JSON.parse(raw); if (['EN','FR','NL'].includes(p.lang)) setLang(p.lang); if (typeof p.dark==='boolean') setDark(p.dark) } catch {} }).catch(()=>{}) }, [])
  const preference = (l,d) => { setLang(l); setDark(d); SecureStore.setItemAsync('taxio-driver-ui',JSON.stringify({lang:l,dark:d})).catch(()=>{}) }
  useEffect(() => { let live=true; setProfile(null); setLogoFailed(false); if (company?.id && supabase) supabase.from('companies').select('id,name,logo_url,slug').eq('id',company.id).maybeSingle().then(({data,error})=>{if(live && !error) setProfile(data)}).catch(()=>{}); return ()=>{live=false} },[company?.id,supabase])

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
  const test = async()=>{setBusy(true);try{await sendNativeTestAlert(session.access_token);setStatus(t('Test alert requested','Alerte test demandée','Testmelding aangevraagd'))}catch(e){setStatus(e.message)}finally{setBusy(false)}}
  return <SafeAreaView style={styles.screen}><StatusBar barStyle={dark?'light-content':'dark-content'}/>{header}
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {!session ? <><View style={[styles.hero,{minHeight:Math.max(210,height*.30)}]}><Image source={{uri:TAXIO_API_ORIGIN+'/taxio-logo.png'}} style={styles.brandLogo} resizeMode="contain"/><Text style={styles.brand}>TAXIO <Text style={{color:'#FFCC00'}}>Driver</Text></Text><Text style={styles.tagline}>{t('Receive trip requests and manage rides','Recevez et gérez vos courses','Ontvang en beheer ritten')}</Text></View><View style={styles.loginForm}>
      <View style={styles.field}><Text style={styles.fieldIcon}>✉</Text><TextInput autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholderTextColor={styles.muted.color} placeholder="Email" value={email} onChangeText={setEmail} style={styles.fieldInput}/></View>
      <View style={styles.field}><Text style={styles.fieldIcon}>⚿</Text><TextInput autoCapitalize="none" secureTextEntry={!showPassword} placeholderTextColor={styles.muted.color} placeholder={t('Password','Mot de passe','Wachtwoord')} value={password} onChangeText={setPassword} style={styles.fieldInput}/><TouchableOpacity accessibilityLabel={showPassword?'Hide password':'Show password'} onPress={()=>setShowPassword(v=>!v)} style={{padding:8}}><Text style={styles.fieldIcon}>{showPassword?'◉':'◎'}</Text></TouchableOpacity></View>
      {button(t('Log in','Connexion','Inloggen'),login,false,busy)}
      {button(t('Register your company','Inscrire votre entreprise','Registreer uw bedrijf'),()=>open('/register'),true)}
      </View></>:<>{identity}
      {tab==='home'&&<><View style={styles.card}><Text style={styles.title}>{connected?t('● Alerts connected','● Alertes connectées','● Meldingen verbonden'):t('Alerts not connected','Alertes non connectées','Meldingen niet verbonden')}</Text><Text style={styles.muted}>{t('Trip requests will appear in notifications.','Les demandes arrivent dans les notifications.','Ritaanvragen verschijnen in meldingen.')}</Text></View><View style={styles.metrics}>{[t('Today’s trips','Courses du jour','Ritten vandaag'),t('Est. trip value','Valeur estimée','Geschatte ritwaarde'),t('Rescue','Rescue','Rescue')].map(label=><View key={label} style={[styles.card,{flex:1}]}><Text style={styles.muted}>{label}</Text><Text style={styles.title}>—</Text></View>)}</View>{button(t('Share QR','Partager QR','QR delen'),()=>setQr(true),false,!slug)}<View style={styles.card}><Text style={styles.title}>{t('Today’s activity','Activité du jour','Activiteit vandaag')}</Text><Text style={styles.muted}>{t('Native trip data is not connected yet.','Les données de courses ne sont pas encore connectées.','Ritgegevens zijn nog niet verbonden.')}</Text>{button(t('Open company dashboard','Ouvrir le tableau de bord','Open bedrijfsdashboard'),()=>open('/dashboard/company'),true)}</View></>}
      {tab==='trips'&&<View style={styles.card}><Text style={styles.title}>{t('Trips','Courses','Ritten')}</Text><Text style={styles.muted}>{t('View your existing trips in the company dashboard.','Consultez vos courses dans le tableau de bord.','Bekijk uw ritten in het bedrijfsdashboard.')}</Text>{button(t('Open trips','Voir les courses','Ritten openen'),()=>open('/dashboard/company'))}</View>}
      {tab==='settings'&&<View style={styles.card}><Text style={styles.title}>{t('Settings','Paramètres','Instellingen')}</Text>{button(t('Test notifications','Tester les alertes','Meldingen testen'),test,true,busy||!connected)}{button(t('Company information','Informations entreprise','Bedrijfsinformatie'),()=>open('/dashboard/company'),true)}{button(t('Support','Assistance','Ondersteuning'),()=>Linking.openURL('mailto:support@taxio.be').catch(()=>{}),true)}{button(t('Log out','Déconnexion','Uitloggen'),logout,true,busy)}</View>}
      </>}
      {busy&&<ActivityIndicator color="#FFC107"/>}{status&&<Text style={styles.muted}>{status}</Text>}
    </ScrollView>
    {session&&<View style={styles.nav}>{[['home',t('Home','Accueil','Home')],['trips',t('Trips','Courses','Ritten')],['settings',t('Settings','Paramètres','Instellingen')]].map(([id,label])=><TouchableOpacity key={id} onPress={()=>setTab(id)} style={styles.navItem}><Text style={[styles.navIcon,{color:tab===id?(dark?'#FFCC00':'#946300'):styles.text.color}]}>{({home:'⌂',trips:'▤',settings:'⚙'})[id]}</Text><Text style={[styles.text,tab===id&&{color:dark?'#FFCC00':'#946300',fontWeight:'800'}]}>{label}</Text></TouchableOpacity>)}</View>}
    <Modal visible={qr&&!!qrUrl&&!!session} transparent animationType="fade" onRequestClose={()=>setQr(false)}><View style={styles.overlay}><View style={styles.card}><Text style={styles.title}>{t('Share your booking page','Partager votre page','Deel uw boekingspagina')}</Text><Text style={styles.text}>{name}</Text><Image accessibilityLabel="Booking QR" style={styles.qr} source={{uri:'https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data='+encodeURIComponent(qrUrl)}}/><Text selectable style={styles.muted}>{shareUrl}</Text>{button(t('Share link','Partager le lien','Link delen'),()=>Share.share({message:shareUrl}).catch(()=>{}))}{button(t('Close','Fermer','Sluiten'),()=>setQr(false),true)}</View></View></Modal>
  </SafeAreaView>
}

function makeStyles(dark) {
 const bg=dark?'#0B1323':'#F5F6F8', surface=dark?'#1E293B':'#FFFFFF', text=dark?'#FFFFFF':'#172033', muted=dark?'#AAB5C6':'#526174', border=dark?'#334155':'#D4DAE4'
 return StyleSheet.create({
 screen:{flex:1,backgroundColor:bg},headerLogo:{width:24,height:24,borderRadius:5},brandLogo:{width:74,height:74},tagline:{color:text,fontSize:15,textAlign:'center',maxWidth:250,lineHeight:21},loginForm:{gap:14,paddingHorizontal:4},field:{flexDirection:'row',alignItems:'center',backgroundColor:surface,borderWidth:1,borderColor:border,borderRadius:10,paddingHorizontal:12,minHeight:52,gap:12},fieldIcon:{color:text,fontSize:20},fieldInput:{flex:1,color:text,fontSize:16,paddingVertical:13},navIcon:{fontSize:23,marginBottom:4},header:{paddingHorizontal:16,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:8},headerName:{flex:1,color:text,fontSize:17,fontWeight:'800'},pill:{flexDirection:'row',alignItems:'center',backgroundColor:surface,borderRadius:24,borderWidth:1,borderColor:border,padding:3},small:{paddingHorizontal:8,paddingVertical:9,borderRadius:18},selected:{backgroundColor:'#FFCC00'},body:{padding:16,gap:16,flexGrow:1},hero:{alignItems:'center',justifyContent:'center',paddingVertical:24,gap:12},brand:{fontSize:32,fontWeight:'900',color:text},card:{backgroundColor:surface,borderWidth:1,borderColor:border,borderRadius:16,padding:14,gap:12},text:{color:text,fontSize:15},title:{color:text,fontSize:18,fontWeight:'800'},muted:{color:muted,fontSize:13,lineHeight:19},input:{backgroundColor:bg,color:text,borderWidth:1,borderColor:border,borderRadius:10,padding:14,fontSize:16},password:{flexDirection:'row',alignItems:'center',gap:10},primary:{backgroundColor:'#FFCC00',borderRadius:10,padding:14,alignItems:'center'},primaryText:{color:'#171C2C',fontWeight:'800'},secondary:{borderWidth:1,borderColor:border,borderRadius:10,padding:14,alignItems:'center'},secondaryText:{color:text,fontWeight:'700'},identity:{flexDirection:'row',gap:12,alignItems:'center'},avatar:{width:52,height:52,borderRadius:14,backgroundColor:surface},initial:{alignItems:'center',justifyContent:'center'},metrics:{flexDirection:'row',gap:6},nav:{flexDirection:'row',backgroundColor:surface,borderTopWidth:1,borderColor:border},navItem:{flex:1,alignItems:'center',paddingVertical:18},overlay:{flex:1,justifyContent:'center',padding:24,backgroundColor:'#0009'},qr:{width:220,height:220,alignSelf:'center',backgroundColor:'#fff',borderRadius:8}
 })
}
