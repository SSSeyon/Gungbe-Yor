const CACHE_NAME = 'little-linguist-v18';
// Written by the loader in index.html: the app, already turned into plain JavaScript.
const COMPILED_CACHE = 'little-linguist-compiled';

// Local app files to pre-cache on install.
const LOCAL_ASSETS = [
  '/Gungbe-Yor/',
  '/Gungbe-Yor/index.html',
  '/Gungbe-Yor/app.json',
  '/Gungbe-Yor/manifest.json',
  '/Gungbe-Yor/icon-192.png',
  '/Gungbe-Yor/icon-512.png',
];

// CDN libraries (browser-ready builds). Pre-cached best-effort so the app works
// offline after the first successful online load. Confetti is inlined in
// index.html so it is not listed here.
const CDN_ASSETS = [
  'https://unpkg.com/react@18/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18/umd/react-dom.production.min.js',
  'https://unpkg.com/@babel/standalone@7.24.7/babel.min.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js',
];

// Keep a copy of a response. The copy is taken HERE, before the caller hands the
// original to the page: a body that has started being read can no longer be copied.
// Always wrap the call in event.waitUntil so the browser does not stop us halfway.
const keep = (key, res) => {
  if (!res || res.status !== 200) return Promise.resolve();
  const copy = res.clone();
  return caches.open(CACHE_NAME).then(c => c.put(key, copy)).catch(() => {});
};
const stored = (key) => caches.open(CACHE_NAME).then(c => c.match(key));

// Network first, but do not leave the child looking at a blank screen on a weak
// signal: after `ms` use the stored copy. The download carries on and is kept for
// next time.
const networkFirst = (event, key, ms) => {
  const network = fetch(event.request);
  event.waitUntil(network.then(res => keep(key, res), () => {}));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => stored(key).then(hit => { if (hit) resolve(hit); }), ms);
    network.then(
      res => { clearTimeout(timer); resolve(res); },
      err => { clearTimeout(timer); stored(key).then(hit => hit ? resolve(hit) : reject(err)); }
    );
  });
};

// -- Install: pre-cache everything ------------------------------------------
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(LOCAL_ASSETS.map(url =>
      fetch(url, { cache: 'no-cache' }).then(res => { if (res.ok) return cache.put(url, res); })
    ));
    await Promise.allSettled(CDN_ASSETS.map(url =>
      fetch(url).then(res => { if (res.ok) return cache.put(url, res); })
    ));
  })());
  self.skipWaiting();
});

// -- Activate: clean up old caches ------------------------------------------
// Several apps live at ssseyon.github.io and share one cache store. Only ever delete
// caches that carry this app's own name.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k.startsWith('little-linguist-') && k !== CACHE_NAME && k !== COMPILED_CACHE)
        .map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

// -- Animated clips (GIFs/) --------------------------------------------------
// Video players ask for pieces of a file ("Range"), and a piece cannot be stored.
// These files are small, so fetch the whole one, keep it, and cut pieces from it.
const clipResponse = async (event, key) => {
  let full = await stored(key);
  if (!full) {
    full = await fetch(key);
    if (full.status !== 200) return full;
    event.waitUntil(keep(key, full));
  }
  const range = /^bytes=(\d*)-(\d*)$/.exec(event.request.headers.get('range') || '');
  if (!range || (!range[1] && !range[2])) return full;
  const body = await full.arrayBuffer();
  const size = body.byteLength;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  return new Response(body.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': full.headers.get('Content-Type') || 'video/mp4',
      'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
};

// -- Fetch -------------------------------------------------------------------
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // CDN libraries: cache-first, they are versioned.
  if (url.hostname === 'unpkg.com' || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))) {
    event.respondWith(stored(request.url).then(hit => hit || fetch(request).then(res => {
      event.waitUntil(keep(request.url, res));
      return res;
    })));
    return;
  }

  if (url.origin !== self.location.origin || !url.pathname.startsWith('/Gungbe-Yor/')) return;

  // Full-length videos are large: straight from the network. "Save for offline" in the
  // app keeps the ones she wants.
  if (url.pathname.startsWith('/Gungbe-Yor/videos/')) return;

  // Everything is stored without its query, so ?t=... cache-busters replace the one
  // copy instead of piling up.
  const key = url.origin + url.pathname;
  if (url.pathname.startsWith('/Gungbe-Yor/GIFs/')) {
    event.respondWith(clipResponse(event, key));
    return;
  }
  event.respondWith(networkFirst(event, key, 4000));
});
