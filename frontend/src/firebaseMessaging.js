import { getApp, getApps, initializeApp } from 'firebase/app'
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging'
import api from './api'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY

export function isFCMConfigured() {
  return Boolean(
    vapidKey
    && firebaseConfig.apiKey
    && firebaseConfig.projectId
    && firebaseConfig.messagingSenderId
    && firebaseConfig.appId,
  )
}

function getFirebaseApp() {
  return getApps().length ? getApp() : initializeApp(firebaseConfig)
}

export async function registerFCMDevice() {
  if (!isFCMConfigured()) {
    throw new Error('Firebase is not configured. Add the Firebase web settings to frontend/.env.')
  }
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported())) {
    throw new Error('Browser push notifications are not supported in this browser.')
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Allow notifications in your browser to enable push alerts.')
  }

  const serviceWorkerUrl = new URL('/firebase-messaging-sw.js', window.location.origin)
  serviceWorkerUrl.searchParams.set('config', JSON.stringify(firebaseConfig))
  const serviceWorkerRegistration = await navigator.serviceWorker.register(serviceWorkerUrl)
  const messaging = getMessaging(getFirebaseApp())
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration,
  })
  if (!token) {
    throw new Error('Firebase did not provide a browser notification token.')
  }

  await api.post('/notifications/devices/', { token })
  localStorage.setItem('bb_fcm_token', token)
  return token
}

export async function unregisterFCMDevice() {
  const token = localStorage.getItem('bb_fcm_token')
  if (!token) return

  await api.delete('/notifications/devices/', { data: { token } })
  localStorage.removeItem('bb_fcm_token')
}

export function listenForPushMessages(onNotification) {
  if (!isFCMConfigured() || !('Notification' in window) || Notification.permission !== 'granted') {
    return () => {}
  }
  return onMessage(getMessaging(getFirebaseApp()), (payload) => {
    onNotification(payload.notification || {})
  })
}
