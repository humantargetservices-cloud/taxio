import React, { useEffect, useMemo, useState } from 'react'
import { Share, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import Svg, { Path } from 'react-native-svg'
import { OutlineIcon } from './OutlineIcon'
import { bookingQr } from './bookingQr.mjs'

export function MyBookingPage({ links, t, styles, loading, dark }) {
  const { width } = useWindowDimensions()
  const [notice, setNotice] = useState('')
  const qr = useMemo(() => links?.qr ? bookingQr(links.qr) : null, [links?.qr])
  useEffect(() => { setNotice('') }, [links?.share])

  const share = async () => {
    try { setNotice(''); await Share.share({ message: links.share }) }
    catch { setNotice(t('Could not share the link.','Impossible de partager le lien.','Link delen is niet gelukt.')) }
  }
  const copy = async () => {
    try {
      if (!(await Clipboard.setStringAsync(links.share))) throw new Error('copy failed')
      setNotice(t('Link copied','Lien copié','Link gekopieerd'))
    } catch { setNotice(t('Could not copy the link.','Impossible de copier le lien.','Link kopiëren is niet gelukt.')) }
  }

  return <View style={ui.page}>
    <Text accessibilityRole="header" style={[styles.title,ui.heading]}>
      {t('My booking page','Ma page de réservation','Mijn boekingspagina')}
    </Text>
    {qr ? <>
      <View style={ui.qrCard}>
        <View accessible accessibilityLabel={t('Passenger booking QR code','Code QR de réservation','QR-code voor boekingen')}>
          <Svg width={Math.min(236,width-78)} height={Math.min(236,width-78)} viewBox={`0 0 ${qr.size} ${qr.size}`} accessible={false}>
            <Path d={qr.path} fill="#111827"/>
          </Svg>
        </View>
        <Text selectable style={ui.url}>{links.display}</Text>
      </View>
      <Text style={[styles.muted,ui.caption]}>
        {t('Show this code to passengers so they can book directly with you.','Montrez ce code aux passagers pour qu’ils réservent directement avec vous.','Toon deze code aan passagiers zodat ze rechtstreeks bij u boeken.')}
      </Text>
      <View style={ui.actions}>
        <TouchableOpacity accessibilityRole="button" onPress={share} style={[styles.primary,ui.action]}>
          <OutlineIcon name="share" color="#171C2C" size={18}/><Text style={styles.primaryText}>{t('Share','Partager','Delen')}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={copy} style={[styles.secondary,ui.action]}>
          <OutlineIcon name="copy" color={styles.text.color} size={18}/><Text style={styles.secondaryText}>{t('Copy link','Copier le lien','Kopieer link')}</Text>
        </TouchableOpacity>
      </View>
      <View style={[styles.card,ui.status]}>
        <OutlineIcon name="link" color={styles.muted.color} size={21}/>
        <View style={ui.flex}><Text style={styles.muted}>{t('Booking link','Lien de réservation','Boekingslink')}</Text>
          <Text style={[styles.text,ui.strong]}>{t('Ready to share','Prêt à partager','Klaar om te delen')}</Text></View>
        <View style={[ui.badge,{backgroundColor:dark?'#15362C':'#DCF4E3'}]}>
          <OutlineIcon name="check" color={dark?'#82E9AC':'#216538'} size={18}/>
        </View>
      </View>
    </> : <View style={[styles.card,ui.empty]}>
      <OutlineIcon name="mypage" color={styles.muted.color} size={28}/>
      <Text style={[styles.muted,ui.caption]}>{loading
        ? t('Loading your booking page…','Chargement de votre page…','Uw boekingspagina wordt geladen…')
        : t('No booking link yet. Check your company profile.','Pas encore de lien. Vérifiez le profil de votre entreprise.','Nog geen boekingslink. Controleer uw bedrijfsprofiel.')}</Text>
    </View>}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={[styles.muted,ui.caption]}>{notice}</Text>}
  </View>
}

const ui=StyleSheet.create({
  page:{width:'100%',maxWidth:540,alignSelf:'center',gap:12},
  heading:{fontSize:25,lineHeight:31,letterSpacing:-.35,marginBottom:2},
  qrCard:{borderRadius:18,backgroundColor:'#FFFFFF',paddingHorizontal:16,paddingTop:10,paddingBottom:16,alignItems:'center',gap:4},
  url:{color:'#111827',fontSize:14,fontWeight:'700',textAlign:'center'},
  caption:{textAlign:'center',marginHorizontal:10},
  actions:{flexDirection:'row',gap:10},
  action:{flex:1,minWidth:0,flexDirection:'row',gap:7,paddingHorizontal:8},
  status:{flexDirection:'row',alignItems:'center',padding:13,gap:12},
  flex:{flex:1,minWidth:0},
  strong:{fontWeight:'700'},
  badge:{padding:8,borderRadius:10},
  empty:{alignItems:'center',padding:20},
})
