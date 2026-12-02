import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { usePrefs } from '../prefs'
import { IconCar, IconEuroMark, IconPower, IconQr, IconShield } from './icons'

export function HomeDashboard({
  online,
  busy,
  todayTrips,
  tripValue,
  rescueCount,
  currentLabel,
  currentRoute,
  latestRoute,
  latestWhen,
  latestFare,
  onToggleOnline,
  onShareQr,
  onOpenCurrent,
  onViewAll,
  onRescue,
}: {
  online: boolean
  busy: boolean
  todayTrips: number
  tripValue: string
  rescueCount: number
  currentLabel: string | null
  currentRoute: string | null
  latestRoute: string | null
  latestWhen: string | null
  latestFare: string | null
  onToggleOnline: () => void
  onShareQr: () => void
  onOpenCurrent: () => void
  onViewAll: () => void
  onRescue: () => void
}) {
  const { colors, t } = usePrefs()
  return (
    <View style={{ gap: 12 }}>
      <View style={[card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={iconBox}><IconCar color="#FFCC00" size={20} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{online ? t.online : t.offline}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{online ? t.ready : t.paused}</Text>
          </View>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: online }} accessibilityLabel={online ? t.online : t.offline} disabled={busy} onPress={onToggleOnline} style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: online ? '#FFCC00' : colors.iconBg, justifyContent: 'center', paddingHorizontal: 3 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignSelf: online ? 'flex-end' : 'flex-start' }} />
          </Pressable>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Stat icon={<IconCar color="#FFCC00" size={18} />} value={String(todayTrips)} label={t.todayTrips} />
        <Stat icon={<IconEuroMark size={18} />} value={tripValue} label={t.estValue} />
        <Stat icon={<IconShield size={18} />} value={String(rescueCount)} label={t.rescueRequests} onPress={onRescue} />
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.shareQr} onPress={onShareQr} style={{ flex: 1, minHeight: 46, borderRadius: 12, backgroundColor: '#FFCC00', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <IconQr color="#0B1323" size={16} />
          <Text style={{ color: '#0B1323', fontWeight: '800' }}>{t.shareQr}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={online ? t.goOffline : t.goOnline} disabled={busy} onPress={onToggleOnline} style={{ flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <IconPower color={colors.text} size={16} />
          <Text style={{ color: colors.text, fontWeight: '700' }}>{online ? t.goOffline : t.goOnline}</Text>
        </Pressable>
      </View>

      {currentRoute ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t.currentTrip} onPress={onOpenCurrent} style={[card, { backgroundColor: colors.card, borderColor: '#FFCC00' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: '#FFCC00', fontSize: 12, fontWeight: '800' }}>{currentLabel || t.currentTrip}</Text>
            <Text style={{ color: '#FFCC00', fontWeight: '800', fontSize: 12 }}>{t.open}</Text>
          </View>
          <Text style={{ color: colors.text, fontWeight: '700', marginTop: 6 }}>{currentRoute}</Text>
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{t.todayActivity}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t.viewAll} onPress={onViewAll}>
          <Text style={{ color: '#FFCC00', fontWeight: '700', fontSize: 13 }}>{t.viewAll}</Text>
        </Pressable>
      </View>

      {latestRoute ? (
        <View style={[card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{latestRoute}</Text>
              {latestWhen ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{latestWhen}</Text> : null}
            </View>
            {latestFare ? <Text style={{ color: colors.text, fontWeight: '800' }}>{latestFare}</Text> : null}
          </View>
        </View>
      ) : (
        <View style={[card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <Text style={{ color: colors.muted }}>{t.noActivity}</Text>
        </View>
      )}
    </View>
  )
}

function Stat({ icon, value, label, onPress }: { icon: React.ReactNode; value: string; label: string; onPress?: () => void }) {
  const { colors } = usePrefs()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', minHeight: 96 }}>
      {icon}
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16, marginTop: 6 }} numberOfLines={1}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 10, textAlign: 'center', marginTop: 4 }}>{label}</Text>
    </Pressable>
  )
}

const card = { borderWidth: 1, borderRadius: 16, padding: 14 }
const iconBox = { width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(255, 204, 0, 0.12)', alignItems: 'center' as const, justifyContent: 'center' as const }
