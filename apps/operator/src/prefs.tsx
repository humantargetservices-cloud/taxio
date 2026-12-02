import AsyncStorage from '@react-native-async-storage/async-storage'
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { strings, type Copy, type Locale } from './i18n/strings'
import { darkTheme, lightTheme, type ThemeColors } from './theme/theme'

export type ColorMode = 'dark' | 'light'

type Prefs = {
  locale: Locale
  mode: ColorMode
  colors: ThemeColors
  t: Copy
  ready: boolean
  setLocale: (locale: Locale) => void
  setMode: (mode: ColorMode) => void
  toggleMode: () => void
}

const PrefsContext = createContext<Prefs | null>(null)
const LOCALE_KEY = 'taxio.driver.locale'
const MODE_KEY = 'taxio.driver.mode'

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en')
  const [mode, setModeState] = useState<ColorMode>('dark')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const [storedLocale, storedMode] = await Promise.all([
          AsyncStorage.getItem(LOCALE_KEY),
          AsyncStorage.getItem(MODE_KEY),
        ])
        if (!active) return
        if (storedLocale === 'en' || storedLocale === 'fr' || storedLocale === 'nl') setLocaleState(storedLocale)
        if (storedMode === 'dark' || storedMode === 'light') setModeState(storedMode)
      } finally {
        if (active) setReady(true)
      }
    })()
    return () => { active = false }
  }, [])

  const setLocale = (next: Locale) => {
    setLocaleState(next)
    void AsyncStorage.setItem(LOCALE_KEY, next)
  }
  const setMode = (next: ColorMode) => {
    setModeState(next)
    void AsyncStorage.setItem(MODE_KEY, next)
  }
  const value = useMemo<Prefs>(() => ({
    locale,
    mode,
    ready,
    colors: mode === 'light' ? lightTheme : darkTheme,
    t: strings[locale],
    setLocale,
    setMode,
    toggleMode: () => setMode(mode === 'dark' ? 'light' : 'dark'),
  }), [locale, mode, ready])

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

export function usePrefs(): Prefs {
  const value = useContext(PrefsContext)
  if (!value) throw new Error('Preferences are unavailable')
  return value
}
