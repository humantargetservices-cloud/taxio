import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { usePrefs } from '../prefs'
import { IconNavigate, IconPhone, IconPin } from './icons'

export function ActiveTrip({
  status,
  fare,
  pickup,
  dropoff,
  whenText,
  passenger,
  phone,
  primaryLabel,
  busy,
  waiting,
  onPrimary,
  onNavigate,
  onCall,
  onBack,
}: {
  status: string
  fare: string
  pickup: string
  dropoff: string
  whenText: string
  passenger: string | null
  phone: string | null
  primaryLabel: string | null
  busy: boolean
  waiting?: boolean
  onPrimary: () => void
  onNavigate: () => void
  onCall: () => void
  onBack: () => void
}) {
  const { colors, t } = usePrefs()
  return (
    <View style={{ gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.home} onPress={onBack}>
        <Text style={{ color: colors.muted, fontWeight: '700' }}>← {t.trips}</Text>
      </Pressable>
      <View style={{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: '#FFCC00', fontWeight: '800', fontSize: 13 }}>{status}</Text>
          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 18 }}>{fare}</Text>
        </View>
        <Place label={t.pickup} value={pickup} />
        <Place label={t.destination} value={dropoff} />
        <Text style={{ color: colors.muted, fontSize: 12 }}>{whenText}</Text>
        {passenger ? <Text style={{ color: colors.text, fontWeight: '700' }}>{t.passenger} · {passenger}</Text> : null}
        {waiting ? <Text style={{ color: colors.muted, fontSize: 13 }}>{t.contactHidden}</Text> : null}
        {phone ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t.call} onPress={onCall} style={outline}>
            <IconPhone color={colors.text} size={16} />
            <Text style={{ color: colors.text, fontWeight: '700' }}>{t.call}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={t.navigate} onPress={onNavigate} style={outline}>
          <IconNavigate color={colors.text} size={16} />
          <Text style={{ color: colors.text, fontWeight: '700' }}>{t.navigate}</Text>
        </Pressable>
        {primaryLabel ? (
          <Pressable accessibilityRole="button" accessibilityLabel={primaryLabel} disabled={busy} onPress={onPrimary} style={{ minHeight: 50, borderRadius: 12, backgroundColor: '#FFCC00', alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
            <Text style={{ color: '#0B1323', fontWeight: '800', fontSize: 16 }}>{busy ? t.sending : primaryLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}

function Place({ label, value }: { label: string; value: string }) {
  const { colors } = usePrefs()
  return (
    <View style={{ gap: 3 }}>
      <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>{label.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <IconPin color="#FFCC00" />
        <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }}>{value}</Text>
      </View>
    </View>
  )
}

const outline = { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: '#334155', flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 }
