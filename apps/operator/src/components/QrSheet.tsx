import * as Clipboard from 'expo-clipboard'
import React, { useEffect } from 'react'
import { BackHandler, Modal, Pressable, Share, Text, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePrefs } from '../prefs'
import { IconCopy, IconShare } from './icons'

export function QrSheet({
  visible,
  companyName,
  pageUrl,
  qrUrl,
  shareUrl,
  onClose,
  onCopied,
}: {
  visible: boolean
  companyName: string
  pageUrl: string | null
  qrUrl: string | null
  shareUrl: string | null
  onClose: () => void
  onCopied: (message: string) => void
}) {
  const { colors, t } = usePrefs()
  const insets = useSafeAreaInsets()
  useEffect(() => {
    if (!visible) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true })
    return () => sub.remove()
  }, [visible, onClose])

  async function copy() {
    if (!pageUrl) { onCopied(t.linkMissing); return }
    await Clipboard.setStringAsync(pageUrl)
    onCopied(t.copied)
  }

  function share() {
    const message = shareUrl || pageUrl
    if (!message) { onCopied(t.linkMissing); return }
    void Share.share({ message, url: message }).catch(() => onCopied(message))
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 22, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}>
        <View style={{ backgroundColor: colors.sheet, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 18, gap: 14 }}>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{t.shareTitle}</Text>
          <Text style={{ color: colors.muted, lineHeight: 20 }}>{t.shareBody.replace('{name}', companyName)}</Text>
          {qrUrl ? (
            <View style={{ alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12 }}>
              <QRCode value={qrUrl} size={196} />
            </View>
          ) : <Text style={{ color: colors.muted }}>{t.linkMissing}</Text>}
          {pageUrl ? <Text style={{ color: '#FFCC00', textAlign: 'center' }}>{pageUrl}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t.copyLink} onPress={() => { void copy() }} style={{ flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <IconCopy color={colors.text} />
              <Text style={{ color: colors.text, fontWeight: '700' }}>{t.copyLink}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t.share} onPress={share} style={{ flex: 1, minHeight: 46, borderRadius: 12, backgroundColor: '#FFCC00', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <IconShare color="#0B1323" />
              <Text style={{ color: '#0B1323', fontWeight: '800' }}>{t.share}</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t.close} onPress={onClose} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.muted, fontWeight: '700' }}>{t.close}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}
