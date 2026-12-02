import React from 'react'
import { Text, TouchableOpacity, View } from 'react-native'
import { theme } from '../theme/theme'
import { IconMenu, IconQr, IconShare } from './icons'

export function BrandBar({ onSettings, onMenu, hidden }: { onSettings: () => void; onMenu?: () => void; hidden?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 6 }}>
      {hidden ? <View style={{ width: 42, height: 42 }} /> : (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Menu" onPress={onMenu || onSettings} style={menuBtn}>
          <IconMenu />
        </TouchableOpacity>
      )}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text>
          <Text style={{ color: theme.gold, fontWeight: '800', letterSpacing: 1.1, fontSize: 16 }}>TAXIO</Text>
          <Text style={{ color: theme.muted, fontWeight: '600', fontSize: 13 }}> / DRIVER</Text>
        </Text>
      </View>
      <View style={{ width: 42, height: 42 }} />
    </View>
  )
}

export function CompanyCard({
  name,
  slogan,
  vatNumber,
  phone,
  statusText,
  hideActions,
  onQr,
  onShare,
}: {
  name: string
  slogan?: string | null
  vatNumber?: string | null
  phone?: string | null
  statusText: string
  hideActions?: boolean
  onQr: () => void
  onShare: () => void
}) {
  const offline = /offline/i.test(statusText)
  const label = statusText.replace(/^[●○]\s*/, '')
  return (
    <View style={{ backgroundColor: theme.company, borderRadius: 18, padding: 16, marginHorizontal: 14, borderWidth: 1, borderColor: theme.cardBorder }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 22, fontWeight: '800' }}>{name}</Text>
          {slogan ? <Text style={{ color: theme.gold, fontStyle: 'italic', fontSize: 13, marginTop: 4 }}>{slogan}</Text> : null}
          {vatNumber ? <Text style={{ color: theme.muted, fontSize: 12, marginTop: 10 }}>BTW: {vatNumber}</Text> : null}
          {phone ? <Text style={{ color: theme.muted, fontSize: 12, marginTop: 2 }}>{phone}</Text> : null}
        </View>
        <View style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: offline ? '#8B97A8' : theme.ok }} />
            <Text style={{ color: offline ? theme.muted : theme.ok, fontSize: 13, fontWeight: '700' }}>{label}</Text>
          </View>
          {hideActions ? null : (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Show company booking QR code" onPress={onQr} style={iconBtn}><IconQr size={18} /></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Share company booking link" onPress={onShare} style={iconBtn}><IconShare size={18} /></TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </View>
  )
}

const menuBtn = { width: 42, height: 42, alignItems: 'center' as const, justifyContent: 'center' as const }
const iconBtn = { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.iconBg, alignItems: 'center' as const, justifyContent: 'center' as const }
