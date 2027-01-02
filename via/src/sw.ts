/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

declare const self: ServiceWorkerGlobalScope
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/__\//] }))
// Only public images and map tiles are cached here. Documents and personal data never pass through this cache.
registerRoute(({ url }) => url.hostname.endsWith('wikimedia.org'), new CacheFirst({ cacheName: 'photos', plugins: [new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 60 * 86400 })] }))
registerRoute(({ url }) => url.hostname === 'tile.openstreetmap.org', new StaleWhileRevalidate({ cacheName: 'tiles', plugins: [new ExpirationPlugin({ maxEntries: 400, maxAgeSeconds: 30 * 86400 })] }))

self.addEventListener('message', (e) => { if (e.data?.type === 'SKIP_WAITING') void self.skipWaiting() })

/** The backend sends data-only messages, so the text shown is exactly what the app composed. */
self.addEventListener('push', (e) => {
  const d = (e.data?.json()?.data ?? {}) as { title?: string; body?: string; url?: string; id?: string }
  e.waitUntil(self.registration.showNotification(d.title ?? 'VIA', { body: d.body, tag: d.id, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const path = (e.notification.data?.url as string) || '/'
  const to = new URL(path, self.location.origin)
  if (to.origin !== self.location.origin) return
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (list) => { const c = list[0] as WindowClient | undefined; if (c) { await c.focus(); await c.navigate(to.href) } else await self.clients.openWindow(to.href) }))
})
