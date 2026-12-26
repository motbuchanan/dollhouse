// Keeps the game on the phone so it opens with no signal, and brings in new versions.
// Change VERSION on every upload (match the build line in index.html), or phones will not update.
const VERSION = '0.2';
const CACHE = 'dollhouse-game-' + VERSION;
const FILES = ['index.html', 'world.js', 'life.js', 'catalog.js', 'photo.js', 'three-kit.js', 'furniture.bin', 'manifest.json', 'fredoka.woff2', 'nunito.woff2', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', event => event.waitUntil(saveFiles()));
self.addEventListener('activate', event => event.waitUntil(removeOldVersions()));
self.addEventListener('message', event => { if (event.data === 'use-new-version') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  const name = savedName(event.request);
  if (name) event.respondWith(fromCacheFirst(event.request, name));
});

async function saveFiles() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' })));
}

// Only this game's own old copies. Other apps on the same address keep theirs.
async function removeOldVersions() {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith('dollhouse-game-') && n !== CACHE).map(n => caches.delete(n)));
  await self.clients.claim();
}

// Which saved file answers this request, or null to leave it to the network.
function savedName(request) {
  const url = new URL(request.url), folder = new URL('./', self.location).pathname;
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(folder) || url.searchParams.has('check')) return null;
  const name = url.pathname.slice(folder.length) || 'index.html';
  return FILES.includes(name) ? name : null;
}

async function fromCacheFirst(request, name) {
  const saved = await (await caches.open(CACHE)).match(name);
  return saved || fetch(request);
}
