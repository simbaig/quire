// Quire service worker — offline app shell (with the ebook reader; the PDF engine is cached on first use), cached fonts and book covers.
const VERSION = 'quire-v17';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/core.js', 'js/store.js', 'js/ui.js', 'js/api.js', 'js/fx.js', 'js/flows.js', 'js/sample.js', 'js/sync.js', 'js/recs.js', 'js/config.js', 'js/files.js', 'js/ebook.js', 'js/editions.js', 'js/speech.js', 'js/lookup.js', 'js/highlights.js', 'js/clippings.js',
  'js/views/home.js', 'js/views/library.js', 'js/views/book.js', 'js/views/add.js', 'js/views/planner.js', 'js/views/stats.js', 'js/views/settings.js', 'js/views/next.js', 'js/views/wrapped.js', 'js/views/reader.js', 'js/views/account.js', 'js/views/vocab.js', 'js/quick.js', 'js/snap.js', 'js/review.js',
  'vendor/supabase/supabase.js',
  'vendor/foliate-js/view.js', 'vendor/foliate-js/epubcfi.js', 'vendor/foliate-js/progress.js', 'vendor/foliate-js/overlayer.js', 'vendor/foliate-js/text-walker.js',
  'vendor/foliate-js/paginator.js', 'vendor/foliate-js/fixed-layout.js', 'vendor/foliate-js/epub.js', 'vendor/foliate-js/mobi.js', 'vendor/foliate-js/fb2.js', 'vendor/foliate-js/comic-book.js', 'vendor/foliate-js/search.js', 'vendor/foliate-js/tts.js', 'vendor/foliate-js/vendor/zip.js', 'vendor/foliate-js/vendor/fflate.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
];
const RUNTIME = 'quire-fonts';
const COVERS = 'folio-covers';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![VERSION, RUNTIME, COVERS].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trimCache(name, max) {
  const c = await caches.open(name), keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // book search APIs: always live
  if (/googleapis\.com\/books|openlibrary\.org\/search/.test(url.href)) return;

  // app shell: network first (always the latest version), cache when offline
  if (url.origin === self.location.origin) {
    e.respondWith(caches.open(VERSION).then(async (c) => {
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r.ok) c.put(req, r.clone());
        return r;
      } catch (err) {
        const hit = await c.match(req, { ignoreSearch: true });
        return hit || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
      }
    }));
    return;
  }

  // fonts: cache first
  if (/fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    e.respondWith(caches.open(RUNTIME).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque') c.put(req, r.clone());
      return r;
    }));
    return;
  }

  // covers: cache first, keep the last 600
  // (CORS image requests — used for colours and share images — go straight to the network)
  if (req.destination === 'image' && req.mode !== 'cors' && /covers\.openlibrary\.org|archive\.org|books\.google|googleusercontent/.test(url.host)) {
    e.respondWith(caches.open(COVERS).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); trimCache(COVERS, 600); }
        return r;
      } catch (err) { return Response.error(); }
    }));
  }
});
