import React, { useEffect, useState } from 'react'
import { Linking, StatusBar, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { integrationConfigured, loginOperator, operatorDb, readCompanyBookings, readCompanyRescueOffers, resolveOperatorCompany, restoreOperatorCompany, type RescueOffer } from './src/backend'
import { LoginScreen } from './src/components/LoginScreen'
import { PrefsProvider, usePrefs } from './src/prefs'
import { ensureOfferChannel, registerOperatorForPush, revokeOperatorPush, sendStagingTestPush } from './src/pushRegistration'
import { Workspace, type DriverBooking } from './src/screens/Workspace'
import { canOpenPublicUrl, registrationUrl } from './src/utils/environment'

function DriverApp() {
  const { t, mode, colors } = usePrefs()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [company, setCompany] = useState<{ id: string; name: string; slug?: string | null; logo_url?: string | null; availability_status?: string | null; slogan?: string | null; vat_number?: string | null; phone?: string | null } | null>(null)
  const [bookings, setBookings] = useState<DriverBooking[]>([])
  const [rescue, setRescue] = useState<RescueOffer[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [restoring, setRestoring] = useState(integrationConfigured)
  const [pushStatus, setPushStatus] = useState('Alerts not registered')
  const [pushPermission, setPushPermission] = useState('unknown')
  const [lastAlertTest, setLastAlertTest] = useState('No test sent from this phone')
  const [testAlertBusy, setTestAlertBusy] = useState(false)

  useEffect(() => { void ensureOfferChannel() }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const existing = await restoreOperatorCompany()
        if (existing && active) {
          const rows = await readCompanyBookings(existing.id)
          if (active) {
            setCompany(existing)
            setBookings(rows)
            try { setRescue(await readCompanyRescueOffers(existing.id)) } catch { /* rescue may be unavailable */ }
            const push = await registerOperatorForPush(existing.id)
            if (active) { setPushStatus(push.ok ? 'Alerts registered on this phone' : push.code); setPushPermission(push.permission) }
          }
        }
      } catch { /* login stays visible */ }
      finally { if (active) setRestoring(false) }
    })()
    return () => { active = false }
  }, [])

  async function signIn() {
    if (!integrationConfigured || busy || restoring) return
    setBusy(true); setMessage('')
    try {
      const session = await loginOperator(email, password)
      const owner = await resolveOperatorCompany(session.user.id)
      if (!owner || owner.status !== 'approved') throw Error(t.noApproved)
      const rows = await readCompanyBookings(owner.id)
      setCompany(owner)
      setBookings(rows)
      try { setRescue(await readCompanyRescueOffers(owner.id)) } catch { /* rescue may be unavailable */ }
      const push = await registerOperatorForPush(owner.id)
      setPushStatus(push.ok ? 'Alerts registered on this phone' : push.code)
      setPushPermission(push.permission)
      setPassword('')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t.signInFailed)
      await operatorDb?.auth.signOut()
    } finally { setBusy(false) }
  }

  async function testAlert() {
    if (testAlertBusy) return
    setTestAlertBusy(true)
    const result = await sendStagingTestPush()
    setLastAlertTest(result.ok ? 'Test accepted by staging. Confirm it appears on this phone.' : result.code)
    setTestAlertBusy(false)
  }

  async function signOut() {
    await revokeOperatorPush()
    await operatorDb?.auth.signOut()
    setCompany(null); setBookings([]); setRescue([])
  }

  if (company) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar barStyle={mode === 'light' ? 'dark-content' : 'light-content'} backgroundColor={colors.bg} />
        <Workspace companyName={company.name} logoUrl={company.logo_url} slug={company.slug} slogan={company.slogan} vatNumber={company.vat_number} phone={company.phone} demo={false} companyId={company.id} initialAvailability={company.availability_status} initialBookings={bookings} initialRescue={rescue} pushStatus={pushStatus} pushPermission={pushPermission} lastAlertTest={lastAlertTest} onTestAlert={testAlert} testAlertBusy={testAlertBusy} onSignOut={signOut} />
      </View>
    )
  }

  return (
    <LoginScreen
      email={email}
      password={password}
      busy={busy}
      disabled={restoring || !integrationConfigured}
      message={message || (!integrationConfigured && !restoring ? t.notConfigured : '')}
      onEmail={setEmail}
      onPassword={setPassword}
      onLogin={() => { void signIn() }}
      onRegister={() => {
        const url = registrationUrl()
        if (canOpenPublicUrl(url)) void Linking.openURL(url)
      }}
    />
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PrefsProvider>
        <DriverApp />
      </PrefsProvider>
    </SafeAreaProvider>
  )
}
