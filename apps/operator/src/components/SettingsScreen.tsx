import Constants from 'expo-constants'
import React, { useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import type { Locale } from '../i18n/strings'
import { usePrefs } from '../prefs'
import { canOpenPublicUrl, legalUrl } from '../utils/environment'
import { IconBell, IconBuilding, IconGlobe, IconInfo, IconLogout, IconMoon } from './icons'

const LOCALES: Locale[] = ['en', 'fr', 'nl']

export function SettingsScreen({
  companyName,
  slogan,
  vatNumber,
  phone,
  notificationsOn,
  testBusy,
  onTestAlert,
  onLogout,
}: {
  companyName: string
  slogan?: string | null
  vatNumber?: string | null
  phone?: string | null
  notificationsOn: boolean
  testBusy?: boolean
  onTestAlert?: () => void
  onLogout: () => void
}) {
  const { colors, t, locale, mode, setLocale, setMode } = usePrefs()
  const [open, setOpen] = useState<'' | 'company' | 'alerts' | 'about'>('')
  const version = Constants.expoConfig?.version || '1.0.0'
  const rowBorder = { borderTopWidth: 1, borderTopColor: colors.line }
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{t.settings}</Text>
      <View style={{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, overflow: 'hidden' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.companyInfo} onPress={() => setOpen(current => current === 'company' ? '' : 'company')} style={row}>
          <IconBuilding />
          <Text style={[label, { color: colors.text }]}>{t.companyInfo}</Text>
        </Pressable>
        {open === 'company' ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 4 }}>
            <Text style={{ color: colors.text, fontWeight: '800' }}>{companyName}</Text>
            {slogan ? <Text style={{ color: colors.muted }}>{slogan}</Text> : null}
            {vatNumber ? <Text style={{ color: colors.muted }}>{t.vat}: {vatNumber}</Text> : null}
            {phone ? <Text style={{ color: colors.muted }}>{t.phone}: {phone}</Text> : null}
          </View>
        ) : null}

        <View style={[row, rowBorder]}>
          <IconGlobe />
          <Text style={[label, { color: colors.text }]}>{t.language}</Text>
          <View style={{ flexDirection: 'row', backgroundColor: colors.bg, borderRadius: 8, overflow: 'hidden' }}>
            {LOCALES.map(code => {
              const active = locale === code
              return (
                <Pressable key={code} accessibilityRole="button" accessibilityLabel={code.toUpperCase()} onPress={() => setLocale(code)} style={{ paddingHorizontal: 8, paddingVertical: 5, backgroundColor: active ? '#FFCC00' : 'transparent' }}>
                  <Text style={{ color: active ? '#0B1323' : colors.muted, fontSize: 11, fontWeight: '800' }}>{code.toUpperCase()}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View style={[row, rowBorder]}>
          <IconMoon color="#FFCC00" />
          <Text style={[label, { color: colors.text }]}>{t.darkMode}</Text>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: mode === 'dark' }} accessibilityLabel={t.darkMode} onPress={() => setMode(mode === 'dark' ? 'light' : 'dark')} style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: mode === 'dark' ? '#FFCC00' : colors.iconBg, justifyContent: 'center', paddingHorizontal: 3 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignSelf: mode === 'dark' ? 'flex-end' : 'flex-start' }} />
          </Pressable>
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel={t.notifications} onPress={() => setOpen(current => current === 'alerts' ? '' : 'alerts')} style={[row, rowBorder]}>
          <IconBell color="#FFCC00" />
          <Text style={[label, { color: colors.text }]}>{t.notifications}</Text>
        </Pressable>
        {open === 'alerts' ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
            <Text style={{ color: colors.muted }}>{notificationsOn ? t.notificationsOn : t.notificationsOff}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t.notifications} onPress={() => { void Linking.openSettings() }}>
              <Text style={{ color: '#FFCC00', fontWeight: '700' }}>{t.notifications}</Text>
            </Pressable>
            {onTestAlert ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t.testAlert} disabled={testBusy} onPress={onTestAlert}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{testBusy ? t.sendingTest : t.testAlert}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <Pressable accessibilityRole="button" accessibilityLabel={t.support} onPress={() => { const url = legalUrl('/contact'); if (canOpenPublicUrl(url)) void Linking.openURL(url) }} style={[row, rowBorder]}>
          <IconInfo />
          <Text style={[label, { color: colors.text }]}>{t.support}</Text>
        </Pressable>

        <Pressable accessibilityRole="button" accessibilityLabel={t.about} onPress={() => setOpen(current => current === 'about' ? '' : 'about')} style={[row, rowBorder]}>
          <IconInfo />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{t.about}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{t.versionLine.replace('{version}', version)} — {t.legal}</Text>
          </View>
        </Pressable>
        {open === 'about' ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 8 }}>
            <Link label={t.privacy} url={legalUrl('/privacy')} />
            <Link label={t.terms} url={legalUrl('/terms')} />
            <Link label={t.companyTerms} url={legalUrl('/company-terms')} />
          </View>
        ) : null}
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel={t.logout} onPress={onLogout} style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <IconLogout />
        <Text style={{ color: '#FCA5A5', fontWeight: '800' }}>{t.logout}</Text>
      </Pressable>
    </View>
  )
}

function Link({ label, url }: { label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => { if (canOpenPublicUrl(url)) void Linking.openURL(url) }}>
      <Text style={{ color: '#FFCC00', fontWeight: '700' }}>{label}</Text>
    </Pressable>
  )
}

const row = { minHeight: 54, paddingHorizontal: 14, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 }
const label = { flex: 1, fontWeight: '700' as const, fontSize: 15 }
