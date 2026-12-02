export type ThemeColors = {
  bg: string
  card: string
  company: string
  iconBg: string
  tab: string
  cardBorder: string
  line: string
  text: string
  muted: string
  faint: string
  gold: string
  price: string
  goldText: string
  blue: string
  danger: string
  ok: string
  warn: string
  input: string
  inputText: string
  sheet: string
  overlay: string
}

export const darkTheme: ThemeColors = {
  bg: '#0B1323',
  card: '#1E293B',
  company: '#1E293B',
  iconBg: '#334155',
  tab: '#0B1323',
  cardBorder: '#334155',
  line: '#334155',
  text: '#FFFFFF',
  muted: '#94A3B8',
  faint: '#94A3B8',
  gold: '#FFCC00',
  price: '#FFFFFF',
  goldText: '#0B1323',
  blue: '#FFCC00',
  danger: '#FCA5A5',
  ok: '#34D399',
  warn: '#FDE68A',
  input: '#1E293B',
  inputText: '#FFFFFF',
  sheet: '#0B1323',
  overlay: 'rgba(2, 6, 16, 0.62)',
}

export const lightTheme: ThemeColors = {
  bg: '#F8FAFC',
  card: '#FFFFFF',
  company: '#FFFFFF',
  iconBg: '#E2E8F0',
  tab: '#FFFFFF',
  cardBorder: '#E2E8F0',
  line: '#E2E8F0',
  text: '#0B1323',
  muted: '#475569',
  faint: '#64748B',
  gold: '#FFCC00',
  price: '#0B1323',
  goldText: '#0B1323',
  blue: '#FFCC00',
  danger: '#B91C1C',
  ok: '#047857',
  warn: '#92400E',
  input: '#FFFFFF',
  inputText: '#0B1323',
  sheet: '#FFFFFF',
  overlay: 'rgba(15, 23, 42, 0.4)',
}

/** Dark palette kept for modules that read the constant. Screens use usePrefs().colors. */
export const theme = darkTheme
