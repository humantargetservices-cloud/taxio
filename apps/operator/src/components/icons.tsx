import React from 'react'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

type IconProps = { color?: string; size?: number }

export function IconHome({ color = '#FFC329', size = 22 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" /></Svg>
}
export function IconTrips({ color = '#7E8DA6', size = 22 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="7" cy="7" r="2.2" stroke={color} strokeWidth="1.8" /><Circle cx="17" cy="17" r="2.2" stroke={color} strokeWidth="1.8" /><Path d="M9 8.5c2.2 0 3.2 2 4 4.2.7 1.8 1.4 3.3 3.8 3.3" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconEuro({ color = '#7E8DA6', size = 22 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M16.2 7.2A5 5 0 0 0 8 10.2M16.2 16.8A5 5 0 0 1 8 13.8M6.5 10.5h7.2M6.5 13.5h7.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconAccount({ color = '#7E8DA6', size = 22 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="8" r="3" stroke={color} strokeWidth="1.8" /><Path d="M6.2 19.2c.9-2.8 3-4.2 5.8-4.2s4.9 1.4 5.8 4.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconShare({ color = '#D5DEEE', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="7" cy="12" r="2" stroke={color} strokeWidth="1.8" /><Circle cx="17" cy="7" r="2" stroke={color} strokeWidth="1.8" /><Circle cx="17" cy="17" r="2" stroke={color} strokeWidth="1.8" /><Path d="m9 11 6-3M9 13l6 3" stroke={color} strokeWidth="1.8" /></Svg>
}
export function IconQr({ color = '#D5DEEE', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Rect x="4" y="4" width="6" height="6" rx="1" stroke={color} strokeWidth="1.8" /><Rect x="14" y="4" width="6" height="6" rx="1" stroke={color} strokeWidth="1.8" /><Rect x="4" y="14" width="6" height="6" rx="1" stroke={color} strokeWidth="1.8" /><Path d="M14 14h3v3M18 18h2v2M14 18v2" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconNavigate({ color = '#F4F7FB', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="m4 11 16-7-7 16-2-7-7-2Z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" /></Svg>
}
export function IconPhone({ color = '#F4F7FB', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M8 4h2.4l1 3.4-1.7 1a12 12 0 0 0 5 5l1-1.7L19.2 13V16a2 2 0 0 1-2.2 2A16 16 0 0 1 6 6.2 2 2 0 0 1 8 4Z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" /></Svg>
}
export function IconSettings({ color = '#F3F5FA', size = 19 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M14 17H5M19 7H10" stroke={color} strokeWidth="1.8" strokeLinecap="round" /><Circle cx="17" cy="17" r="3" stroke={color} strokeWidth="1.8" /><Circle cx="7" cy="7" r="3" stroke={color} strokeWidth="1.8" /></Svg>
}
export function IconClock({ color = '#172030', size = 19 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="12" r="7.5" stroke={color} strokeWidth="1.8" /><Path d="M12 8.5V12l2.5 1.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconMenu({ color = '#F4F7FB', size = 22 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M4 7h16M4 12h16M4 17h16" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconCar({ color = '#F5C518', size = 22 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M4 15v2a1 1 0 0 0 1 1h1.2a2 2 0 0 0 3.6 0h4.4a2 2 0 0 0 3.6 0H19a1 1 0 0 0 1-1v-2l-1.6-4.2A2 2 0 0 0 16.5 9H7.5a2 2 0 0 0-1.9 1.4L4 15Z" stroke={color} strokeWidth="1.7" strokeLinejoin="round" /><Circle cx="8" cy="16.2" r="1.1" fill={color} /><Circle cx="16" cy="16.2" r="1.1" fill={color} /></Svg>
}
export function IconBell({ color = '#9AA6B8', size = 22 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M6.5 16.5h11l-1.2-1.6V11a4.3 4.3 0 0 0-8.6 0v3.9L6.5 16.5Z" stroke={color} strokeWidth="1.7" strokeLinejoin="round" /><Path d="M10 16.5a2 2 0 0 0 4 0" stroke={color} strokeWidth="1.7" strokeLinecap="round" /></Svg>
}
export function IconPin({ color = '#9AA6B8', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" stroke={color} strokeWidth="1.7" /><Circle cx="12" cy="11" r="1.8" stroke={color} strokeWidth="1.7" /></Svg>
}
export function IconPerson({ color = '#9AA6B8', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="8" r="3" stroke={color} strokeWidth="1.7" /><Path d="M6.5 19c.8-2.6 2.8-4 5.5-4s4.7 1.4 5.5 4" stroke={color} strokeWidth="1.7" strokeLinecap="round" /></Svg>
}
export function IconCheck({ color = '#1A1404', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M5 12.5 9.2 17 19 7" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></Svg>
}
export function IconMail({ color = '#94A3B8', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Rect x="3.5" y="5.5" width="17" height="13" rx="2" stroke={color} strokeWidth="1.7" /><Path d="m4.5 7 7.5 6L19.5 7" stroke={color} strokeWidth="1.7" strokeLinejoin="round" /></Svg>
}
export function IconLock({ color = '#94A3B8', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Rect x="5" y="10" width="14" height="10" rx="2" stroke={color} strokeWidth="1.7" /><Path d="M8 10V8a4 4 0 0 1 8 0v2" stroke={color} strokeWidth="1.7" /></Svg>
}
export function IconEye({ color = '#94A3B8', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" stroke={color} strokeWidth="1.7" /><Circle cx="12" cy="12" r="2.4" stroke={color} strokeWidth="1.7" /></Svg>
}
export function IconEyeOff({ color = '#94A3B8', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M4 5.5 19 19" stroke={color} strokeWidth="1.7" strokeLinecap="round" /><Path d="M9.2 6.8A9 9 0 0 1 12 6.5c6 0 9.5 5.5 9.5 5.5a16 16 0 0 1-3.2 3.4M6.1 8.2C3.8 9.8 2.5 12 2.5 12S6 17.5 12 17.5c1.1 0 2.1-.2 3-.6" stroke={color} strokeWidth="1.7" strokeLinecap="round" /></Svg>
}
export function IconMoon({ color = '#FFFFFF', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M16 3.2A8.2 8.2 0 1 0 20.8 14 6.4 6.4 0 0 1 16 3.2Z" stroke={color} strokeWidth="1.7" strokeLinejoin="round" /></Svg>
}
export function IconSun({ color = '#0B1323', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="12" r="3.2" stroke={color} strokeWidth="1.7" /><Path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" stroke={color} strokeWidth="1.7" strokeLinecap="round" /></Svg>
}
export function IconBuilding({ color = '#FFCC00', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M5 20V6.5A1.5 1.5 0 0 1 6.5 5h7A1.5 1.5 0 0 1 15 6.5V20M15 10h2.5A1.5 1.5 0 0 1 19 11.5V20M3.5 20h17" stroke={color} strokeWidth="1.7" strokeLinecap="round" /><Path d="M8 8.5h2M8 12h2M8 15.5h2" stroke={color} strokeWidth="1.7" strokeLinecap="round" /></Svg>
}
export function IconGlobe({ color = '#FFCC00', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="12" r="8" stroke={color} strokeWidth="1.7" /><Path d="M4 12h16M12 4c2.2 2.4 3.3 5.1 3.3 8S14.2 17.6 12 20c-2.2-2.4-3.3-5.1-3.3-8S9.8 6.4 12 4Z" stroke={color} strokeWidth="1.7" /></Svg>
}
export function IconInfo({ color = '#FFCC00', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Circle cx="12" cy="12" r="8" stroke={color} strokeWidth="1.7" /><Path d="M12 11v5M12 8h.01" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconLogout({ color = '#FCA5A5', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M10 7V5.5A1.5 1.5 0 0 1 11.5 4h7A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 10 18.5V17" stroke={color} strokeWidth="1.7" strokeLinecap="round" /><Path d="M4 12h10M11 8.5 14.5 12 11 15.5" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></Svg>
}
export function IconCopy({ color = '#FFFFFF', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Rect x="8" y="8" width="11" height="11" rx="2" stroke={color} strokeWidth="1.7" /><Path d="M6 16H5.5A1.5 1.5 0 0 1 4 14.5v-9A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5V6" stroke={color} strokeWidth="1.7" /></Svg>
}
export function IconPower({ color = '#FFFFFF', size = 16 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M12 3.5v7" stroke={color} strokeWidth="1.8" strokeLinecap="round" /><Path d="M7.2 6.4a7 7 0 1 0 9.6 0" stroke={color} strokeWidth="1.8" strokeLinecap="round" /></Svg>
}
export function IconShield({ color = '#FFCC00', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M12 3.5 19 6.2v5.3c0 4.2-2.8 7.2-7 8.9-4.2-1.7-7-4.7-7-8.9V6.2L12 3.5Z" stroke={color} strokeWidth="1.7" strokeLinejoin="round" /></Svg>
}
export function IconEuroMark({ color = '#FFCC00', size = 18 }: IconProps) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d="M16.5 7.4A5.2 5.2 0 0 0 7.8 11M16.5 16.6A5.2 5.2 0 0 1 7.8 13M6.2 11h7.4M6.2 13.4h7.4" stroke={color} strokeWidth="1.7" strokeLinecap="round" /></Svg>
}
