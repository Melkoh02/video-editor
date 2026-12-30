/*
 * Keeps a copy of the app so it opens without a connection. The build fills in
 * FILES and VERSION (see vite.config.ts); each release gets a cache of its own.
 */
const FILES = ["assets/hanken-grotesk-extra-wght-normal-BG6FhH5l.woff2","assets/hanken-grotesk-latin-ext-wght-normal-dVlIs5W7.woff2","assets/hanken-grotesk-latin-wght-normal-BBq6WAQ2.woff2","assets/hanken-grotesk-vietnamese-wght-normal-pcuEjCY6.woff2","assets/index-Bf_0i1t-.js","assets/index-BpykoKbq.css","favicon.svg","icon-192.png","icon-512.png","icon-apple.png","icon-maskable.png","manifest.webmanifest"]
const VERSION = "9a59509c4530"
const PREFIX = 'video-editor-'
const CACHE = PREFIX + VERSION
const PAGE = './'
const PATIENCE = 3000

self.addEventListener('install', (event) => {
  event.waitUntil(store().then(() => self.skipWaiting()))
})

async function store() {
  const page = await fetch(PAGE, { cache: 'reload' })
  // Just after a release the server can still send the previous page. Try again on the next visit.
  const html = await page.clone().text()
  if (!page.ok || !FILES.filter((file) => /^assets\/index.*\.js$/.test(file)).some((file) => html.includes(file))) {
    throw new Error('The new version is not fully published yet')
  }
  const cache = await caches.open(CACHE)
  await cache.addAll(FILES.map((file) => new Request(file, { cache: file.startsWith('assets/') ? 'default' : 'reload' })))
  await cache.put(PAGE, page)
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      await Promise.all(old.map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  event.respondWith(request.mode === 'navigate' ? openPage(request) : fromCache(request))
})

/** The newest page when online, the stored one when the network is missing or slow. */
async function openPage(request) {
  const stored = await (await caches.open(CACHE)).match(PAGE)
  if (!stored) return fetch(request)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PATIENCE)
  try {
    // Left to the browser, a redirect works even if the app has moved to another address.
    const fresh = await fetch(request.url, { signal: controller.signal, redirect: 'manual' })
    return fresh.ok || fresh.type === 'opaqueredirect' ? fresh : stored
  } catch {
    return stored
  } finally {
    clearTimeout(timer)
  }
}

async function fromCache(request) {
  // Files are stored without an Origin header but the page asks for some with one.
  return (await (await caches.open(CACHE)).match(request, { ignoreVary: true })) ?? fetch(request)
}
