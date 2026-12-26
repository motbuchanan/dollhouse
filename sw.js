// Keeps the game on the phone so it opens with no signal, and brings in new versions.
// build.py writes VERSION and the fingerprint of every file, so an update only downloads what changed.
const VERSION = '0.6', PREFIX = 'dollhouse-game-', CACHE = PREFIX + VERSION;
const FILES = {
  "index.html": "fe1330721f",
  "app.js": "424090f351",
  "catalog.js": "2c1e340f3a",
  "homes.js": "d1d145d8ed",
  "life.js": "3d83a52157",
  "made.js": "ba9fccccb2",
  "painter.js": "6f9aa73209",
  "person.js": "edee3d27ad",
  "room.js": "a1aacb958e",
  "surfaces.js": "ad29067f4c",
  "page.js": "08c4d26ab1",
  "plan.js": "6909738860",
  "walls.js": "ee69d763f7",
  "tune.js": "b24e069c06",
  "guides.js": "25bf72f5c1",
  "lockscreen.js": "8d084eb7ca",
  "contents.js": "bb76f35ca7",
  "house.js": "ed12ce9464",
  "lot.js": "10b0d07e1c",
  "yard.js": "f055133fe6",
  "ground.js": "98267e7b15",
  "feedback.js": "fc4081f75a",
  "three-kit.js": "a036f727f0",
  "manifest.json": "d9d5d89d6a",
  "finishes.json": "3ae6c95160",
  "lamps.json": "b770245764",
  "sizes.json": "4b8e60332a",
  "thumbs.json": "1fd186caad",
  "thumbs.jpg": "ef9ae76046",
  "person.json": "6290c96508",
  "person.bin": "9b5fde7341",
  "surfaces.glb": "eb3c2afd2f",
  "plaster.jpg": "e20b5d1f93",
  "plaster-bumps.jpg": "b8c9a85340",
  "parquet.jpg": "3296c3b555",
  "parquet-bumps.jpg": "bcc4e58842",
  "credits.txt": "5b9d130c29",
  "icon-180.png": "c6f9fef17c",
  "icon-192.png": "7351372312",
  "icon-512.png": "803cf16647",
  "pack-seats.glb": "5a73451946",
  "pack-storage.glb": "86bec295f6",
  "pack-beds.glb": "5b90019399",
  "pack-lights.glb": "a10a98afa9",
  "pack-decor.glb": "42994e6696",
  "pack-kitchen.glb": "3e06c0aa62",
  "pack-hobby.glb": "1ac16ffade",
  "pack-openings.glb": "7533448fd6"
};
const savedAs = name => new URL(name + '?print=' + FILES[name], self.registration.scope).href;

self.addEventListener('install', event => event.waitUntil(saveFiles()));
self.addEventListener('activate', event => event.waitUntil(removeOldVersions()));
self.addEventListener('message', event => { if (event.data === 'use-new-version') self.skipWaiting(); });
self.addEventListener('fetch', event => { const name = savedName(event.request); if (name) event.respondWith(fromPhoneFirst(event.request, name)); });

async function saveFiles() {
  const cache = await caches.open(CACHE), older = (await caches.keys()).filter(n => n.startsWith(PREFIX) && n !== CACHE);
  for (const name of Object.keys(FILES)) await saveOne(cache, older, name);
}
async function saveOne(cache, older, name) {
  const key = savedAs(name); if (await cache.match(key)) return;
  for (const old of older) { const same = await (await caches.open(old)).match(key); if (same) { await cache.put(key, same); return; } }
  const fresh = await fetch(name, { cache: 'no-cache' }); if (!fresh.ok) throw new Error(name + ' did not download'); if (await fingerprint(fresh.clone()) !== FILES[name]) throw new Error(name + ' is not the new copy yet'); await cache.put(key, fresh);
}
// Checks the download is the exact file this version was made with, so a half-finished upload is never kept.
async function fingerprint(response) { const sum = await crypto.subtle.digest('SHA-256', await response.arrayBuffer()); return [...new Uint8Array(sum)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 10); }
// Only this game's own old copies. Other apps on the same address keep theirs.
async function removeOldVersions() { const names = await caches.keys(); await Promise.all(names.filter(n => n.startsWith(PREFIX) && n !== CACHE).map(n => caches.delete(n))); await self.clients.claim(); }
// Which saved file answers this request, or null to leave it to the network.
function savedName(request) {
  const url = new URL(request.url), folder = new URL('./', self.location).pathname; if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(folder) || url.searchParams.has('check')) return null;
  const name = url.pathname.slice(folder.length) || 'index.html'; return name in FILES ? name : null;
}
async function fromPhoneFirst(request, name) { const saved = await (await caches.open(CACHE)).match(savedAs(name)); return saved || fetch(request); }
