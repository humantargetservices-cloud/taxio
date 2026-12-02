import React, { useEffect } from 'react'
import { BackHandler, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { secondsRemaining } from '../utils/bookingState'
import { usePrefs } from '../prefs'
import { IconBell, IconPin } from './icons'

function clock(seconds: number | null): string {
  if (seconds == null) return '--:--'
  const mins = Math.floor(seconds / 60)
  const rest = seconds % 60
  return String(mins).padStart(2, '0') + ':' + String(rest).padStart(2, '0')
}

/** Incoming offer as a bottom sheet. Back does not dismiss it; Decline does. */
export function FullScreenRequest({
  visible,
  kind,
  pickup,
  dropoff,
  whenText,
  fareText,
  deadline,
  now,
  busy,
  error,
  actionsEnabled,
  onAccept,
  onDecline,
}: {
  visible: boolean
  kind: string
  pickup?: string | null
  dropoff?: string | null
  whenText?: string | null
  fareText: string
  deadline?: string | null
  now: number
  busy: boolean
  error?: string
  actionsEnabled: boolean
  onAccept: () => void
  onDecline?: () => void
}) {
  const { t } = usePrefs()
  const insets = useSafeAreaInsets()
  const seconds = secondsRemaining(deadline, now)
  const expired = !visible || seconds == null || seconds <= 0

  useEffect(() => {
    if (!visible) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true)
    return () => sub.remove()
  }, [visible])

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => {}} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2, 6, 16, 0.45)' }}>
        <View style={{ backgroundColor: '#0B1323', borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden', paddingBottom: Math.max(insets.bottom, 14) }}>
          <View style={{ backgroundColor: '#FFCC00', minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <IconBell color="#0B1323" size={18} />
            <Text style={{ color: '#0B1323', fontWeight: '800', fontSize: 16 }}>{t.incomingTrip}</Text>
          </View>
          <View style={{ paddingHorizontal: 18, paddingTop: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16 }}>{kind}</Text>
              <View style={{ backgroundColor: '#1E293B', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ color: '#FFCC00', fontWeight: '800' }}>{expired ? '00:00' : clock(seconds)}</Text>
              </View>
            </View>
            <Line label={t.pickup} value={pickup || t.addressMissing} />
            <Line label={t.destination} value={dropoff || t.addressMissing} />
            {whenText ? (
              <View>
                <Text style={kicker}>{t.scheduled}</Text>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{whenText}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={kicker}>{t.estimatedFare}</Text>
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 18 }}>{fareText}</Text>
            </View>
            {error ? <Text style={{ color: '#FCA5A5' }}>{error}</Text> : null}
            {expired ? <Text style={{ color: '#94A3B8' }}>{t.expired}</Text> : (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={t.decline} disabled={busy || !onDecline} onPress={onDecline} style={{ flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: '#334155', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t.decline}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t.acceptTrip} disabled={busy || !actionsEnabled} onPress={onAccept} style={{ flex: 1.4, minHeight: 50, borderRadius: 12, backgroundColor: '#FFCC00', alignItems: 'center', justifyContent: 'center', opacity: busy || !actionsEnabled ? 0.6 : 1 }}>
                  <Text style={{ color: '#0B1323', fontWeight: '800' }}>{busy ? t.sending : t.acceptTrip}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 3 }}>
      <Text style={kicker}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <IconPin color="#FFCC00" />
        <Text style={{ color: '#FFFFFF', fontWeight: '700', flex: 1 }}>{value}</Text>
      </View>
    </View>
  )
}

const kicker = { color: '#94A3B8', fontSize: 11, fontWeight: '700' as const, letterSpacing: 0.4 }
