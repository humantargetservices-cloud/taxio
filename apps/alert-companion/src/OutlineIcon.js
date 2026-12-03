import React from 'react'
import { View } from 'react-native'
import Bell from 'lucide-react-native/icons/bell'
import Building2 from 'lucide-react-native/icons/building-complex'
import CarFront from 'lucide-react-native/icons/car-front'
import Check from 'lucide-react-native/icons/check'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import CircleDot from 'lucide-react-native/icons/circle-dot'
import ClipboardList from 'lucide-react-native/icons/clipboard-list'
import Clock3 from 'lucide-react-native/icons/clock-3'
import Copy from 'lucide-react-native/icons/copy'
import Eye from 'lucide-react-native/icons/eye'
import EyeOff from 'lucide-react-native/icons/eye-off'
import Globe2 from 'lucide-react-native/icons/earth'
import House from 'lucide-react-native/icons/house'
import Info from 'lucide-react-native/icons/info'
import LifeBuoy from 'lucide-react-native/icons/life-buoy'
import Link2 from 'lucide-react-native/icons/link-horizontal'
import LockKeyhole from 'lucide-react-native/icons/lock-keyhole'
import LogOut from 'lucide-react-native/icons/log-out'
import Mail from 'lucide-react-native/icons/mail'
import MapPin from 'lucide-react-native/icons/map-pin'
import Moon from 'lucide-react-native/icons/moon'
import Navigation from 'lucide-react-native/icons/navigation'
import PlusCircle from 'lucide-react-native/icons/circle-plus'
import QrCode from 'lucide-react-native/icons/qr-code'
import Route from 'lucide-react-native/icons/route'
import Share2 from 'lucide-react-native/icons/share-2'
import ShieldCheck from 'lucide-react-native/icons/shield-check'
import Sun from 'lucide-react-native/icons/sun'
import UserRound from 'lucide-react-native/icons/user-round'
import Wallet from 'lucide-react-native/icons/wallet'
import X from 'lucide-react-native/icons/x'

const icons = {
  mail:Mail, lock:LockKeyhole, eye:Eye, eyeOff:EyeOff, home:House, trips:CarFront, settings:UserRound,
  pin:MapPin, pickup:CircleDot, clock:Clock3, navigate:Navigation, x:X, chevron:ChevronRight,
  company:Building2, moon:Moon, sun:Sun, check:Check, waze:Route,
  mypage:QrCode, copy:Copy, share:Share2, link:Link2, language:Globe2, bell:Bell, support:LifeBuoy,
  info:Info, logout:LogOut, privacy:ShieldCheck, tripLog:ClipboardList, fare:Wallet, rescue:PlusCircle,
}

export function OutlineIcon({ name, color, size=20 }) {
  const Glyph = icons[name]
  return Glyph ? <View accessible={false} importantForAccessibility="no-hide-descendants" style={{width:size,height:size,flexShrink:0}}>
    <Glyph color={color} size={size} strokeWidth={1.85}/>
  </View> : null
}
