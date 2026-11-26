importScripts('https://www.gstatic.com/firebasejs/11.0.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/11.0.0/firebase-messaging-compat.js')

const configValue = new URL(self.location.href).searchParams.get('config')
if (configValue) {
  try {
    firebase.initializeApp(JSON.parse(configValue))
    firebase.messaging().onBackgroundMessage((payload) => {
      const title = payload.notification?.title || 'BudgetBuddy'
      self.registration.showNotification(title, {
        body: payload.notification?.body || '',
        icon: '/favicon.ico',
        data: { url: '/' },
      })
    })
  } catch (error) {
    console.error('Could not initialize Firebase Messaging in the service worker.', error)
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow(event.notification.data?.url || '/'))
})
