import React from 'react'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePrefs } from '../prefs'
import { IconHome, IconSettings, IconTrips } from './icons'

export type DriverTab = 'home' | 'trips' | 'settings'

export function TabBar({ tab, onChange }: { tab: DriverTab; onChange: (tab: DriverTab) => void }) {
  const { colors, t } = usePrefs()
  const insets = useSafeAreaInsets()
  const items: { id: DriverTab; label: string; Icon: typeof IconHome }[] = [
    { id: 'home', label: t.home, Icon: IconHome },
    { id: 'trips', label: t.trips, Icon: IconTrips },
    { id: 'settings', label: t.settings, Icon: IconSettings },
  ]
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.tab, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 8) }}>
      {items.map(item => {
        const active = tab === item.id
        const color = active ? '#FFCC00' : colors.faint
        return (
          <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => onChange(item.id)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, gap: 3 }}>
            <item.Icon color={color} size={20} />
            <Text style={{ color, fontSize: 11, fontWeight: active ? '700' : '500' }}>{item.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
