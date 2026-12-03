import 'react-native-url-polyfill/auto'
import { createElement } from 'react'
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context'
import { registerRootComponent } from 'expo'
import * as Notifications from 'expo-notifications'
import App from './App'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

function TaxioRoot() {
  return createElement(SafeAreaProvider, { initialMetrics: initialWindowMetrics }, createElement(App))
}

registerRootComponent(TaxioRoot)
