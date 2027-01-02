/* Pantheon Survivors — Video-Safe Auto-Updating PWA Service Worker */
const SHELL_CACHE = 'pantheon-survivors-shell-v3';
const ASSET_CACHE = 'pantheon-survivors-assets-v3';
const ACTIVE_CACHES = new Set([SHELL_CACHE, ASSET_CACHE]);
const MAX_SW_CACHED_BYTES = 5 * 1024 * 1024; // 5 MB cap per cached static/audio asset

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableResponse(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') {
    return false;
  }
  const len = response.headers.get('content-length');
  if (len) {
    const bytes = Number(len);
    if (Number.isFinite(bytes) && bytes > MAX_SW_CACHED_BYTES) {
      return false;
    }
  }
  return true;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 1. Only intercept GET requests
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 2. Never intercept cross-origin requests (Google Drive OAuth, Fonts, APIs, etc.)
  if (url.origin !== self.location.origin) return;

  // 3. Never intercept HTTP Range requests or video files (.webm / .mp4)
  //    Preserves native 206 Partial Content streaming on iOS Safari & Android Chrome
  if (request.headers.has('range')) return;
  if (request.destination === 'video') return;
  if (/\.(webm|mp4|m4v|mov|ogv)$/i.test(url.pathname)) return;

  // 4. Never intercept the Service Worker script itself
  if (url.pathname.endsWith('/sw.js')) return;

  // 5. Network-First for HTML navigations and JSON / Web App Manifests
  //    Ensures new deploys and ?v=N asset manifest updates appear immediately on reload
  const isNavigationOrManifest =
    request.mode === 'navigate' ||
    request.destination === 'document' ||
    url.pathname.endsWith('/') ||
    /\.(html|json|webmanifest)$/i.test(url.pathname);

  if (isNavigationOrManifest) {
    event.respondWith(
      fetch(request)
        .then((networkRes) => {
          if (isCacheableResponse(networkRes)) {
            const copy = networkRes.clone();
            event.waitUntil(
              caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)),
            );
          }
          return networkRes;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          if (request.mode === 'navigate') {
            const fallback = await caches.match('./index.html');
            if (fallback) return fallback;
          }
          return Response.error();
        }),
    );
    return;
  }

  // 6. Cache-First for immutable Vite hashed build bundles (/assets/*.js, .css, .woff2)
  const isHashedBundle =
    url.pathname.includes('/assets/') &&
    /\.(js|css|woff2?)$/i.test(url.pathname);

  if (isHashedBundle) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkRes = await fetch(request);
        if (isCacheableResponse(networkRes)) {
          cache.put(request, networkRes.clone());
        }
        return networkRes;
      }),
    );
    return;
  }

  // 7. Stale-While-Revalidate for sprites, icons, UI images, and small audio assets
  //    Matches full request (including query string ?v=N) so versioned assets never collide
  const isStaticMedia =
    /\.(png|webp|jpg|jpeg|svg|ico|mp3|ogg|wav)$/i.test(url.pathname);

  if (isStaticMedia) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((networkRes) => {
            if (isCacheableResponse(networkRes)) {
              cache.put(request, networkRes.clone());
            }
            return networkRes;
          })
          .catch(() => cached);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }
        const fresh = await networkFetch;
        return fresh || Response.error();
      }),
    );
  }
});
