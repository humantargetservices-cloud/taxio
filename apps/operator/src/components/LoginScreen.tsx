import React, { useState } from 'react'
import { Image, ImageBackground, KeyboardAvoidingView, Platform, Pressable, StatusBar, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePrefs } from '../prefs'
import { IconEye, IconEyeOff, IconLock, IconMail } from './icons'

const night = require('../../assets/login-night.jpg')
const logo = require('../../assets/taxio-logo.png')

export function LoginScreen({
  email,
  password,
  busy,
  disabled,
  message,
  onEmail,
  onPassword,
  onLogin,
  onRegister,
}: {
  email: string
  password: string
  busy: boolean
  disabled?: boolean
  message: string
  onEmail: (value: string) => void
  onPassword: (value: string) => void
  onLogin: () => void
  onRegister: () => void
}) {
  const { t } = usePrefs()
  const insets = useSafeAreaInsets()
  const [showPassword, setShowPassword] = useState(false)
  return (
    <ImageBackground source={night} style={{ flex: 1, backgroundColor: '#0B1323' }} resizeMode="cover">
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <View style={{ flex: 1, backgroundColor: 'rgba(11, 19, 35, 0.28)' }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, paddingTop: insets.top + 28, paddingBottom: Math.max(insets.bottom, 18), paddingHorizontal: 28 }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 12 }}>
            <Image source={logo} accessibilityLabel="TAXIO" style={{ width: 148, height: 148 }} resizeMode="contain" />
          </View>
          <View style={{ gap: 12, marginBottom: 8 }}>
            <View style={field}>
              <IconMail />
              <TextInput
                accessibilityLabel={t.email}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                value={email}
                onChangeText={onEmail}
                placeholder={t.email}
                placeholderTextColor="#94A3B8"
                style={input}
              />
            </View>
            <View style={field}>
              <IconLock />
              <TextInput
                accessibilityLabel={t.password}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={onPassword}
                placeholder={t.password}
                placeholderTextColor="#94A3B8"
                style={input}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword(value => !value)} hitSlop={8}>
                {showPassword ? <IconEyeOff /> : <IconEye />}
              </Pressable>
            </View>
            {message ? <Text style={{ color: '#FCA5A5', fontSize: 13 }}>{message}</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={t.login} disabled={busy || disabled} onPress={onLogin} style={{ backgroundColor: '#FFCC00', borderRadius: 12, minHeight: 50, alignItems: 'center', justifyContent: 'center', opacity: busy || disabled ? 0.7 : 1 }}>
              <Text style={{ color: '#0B1323', fontWeight: '800', fontSize: 16 }}>{busy ? t.signingIn : t.login}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t.register} onPress={onRegister} style={{ borderWidth: 1.5, borderColor: '#FFCC00', borderRadius: 12, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>{t.register}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </ImageBackground>
  )
}

const field = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, backgroundColor: 'rgba(11, 19, 35, 0.82)', borderWidth: 1, borderColor: 'rgba(51, 65, 85, 0.9)', borderRadius: 12, paddingHorizontal: 14, minHeight: 50 }
const input = { flex: 1, color: '#FFFFFF', fontSize: 15, paddingVertical: 12 }
