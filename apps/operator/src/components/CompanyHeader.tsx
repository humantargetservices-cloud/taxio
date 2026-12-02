import React from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import type { Locale } from '../i18n/strings'
import { usePrefs } from '../prefs'
import { IconMoon, IconSun } from './icons'

const LOCALES: Locale[] = ['en', 'fr', 'nl']

export function CompanyHeader({ name, logoUrl }: { name: string; logoUrl?: string | null }) {
  const { colors, locale, mode, setLocale, toggleMode } = usePrefs()
  const initial = (name || 'T').trim().charAt(0).toUpperCase()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 }}>
      {logoUrl ? (
        <Image source={{ uri: logoUrl }} style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: colors.iconBg }} />
      ) : (
        <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: '#FFCC00', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#0B1323', fontWeight: '800' }}>{initial}</Text>
        </View>
      )}
      <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 16, fontWeight: '800' }}>{name}</Text>
      <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: 8, borderWidth: 1, borderColor: colors.cardBorder, overflow: 'hidden' }}>
        {LOCALES.map(code => {
          const active = locale === code
          return (
            <Pressable key={code} accessibilityRole="button" accessibilityLabel={code.toUpperCase()} onPress={() => setLocale(code)} style={{ paddingHorizontal: 8, paddingVertical: 5, backgroundColor: active ? '#FFCC00' : 'transparent' }}>
              <Text style={{ color: active ? '#0B1323' : colors.muted, fontSize: 11, fontWeight: '800' }}>{code.toUpperCase()}</Text>
            </Pressable>
          )
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={mode === 'dark' ? 'Light mode' : 'Dark mode'} onPress={toggleMode} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        {mode === 'dark' ? <IconMoon color={colors.text} /> : <IconSun color={colors.text} />}
      </Pressable>
    </View>
  )
}
