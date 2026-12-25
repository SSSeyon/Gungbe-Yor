const CACHE_NAME = 'little-linguist-v33';
// Clips (GIFs/) and stills (art/). Kept through app updates.
const MEDIA_CACHE = 'little-linguist-media';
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
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k.startsWith('little-linguist-') && ![CACHE_NAME, COMPILED_CACHE, MEDIA_CACHE].includes(k));
    const media = await caches.open(MEDIA_CACHE);
    for (const k of old) {
      // Carry over the clips an earlier version had already downloaded.
      const from = await caches.open(k);
      for (const req of await from.keys()) {
        if (new URL(req.url).pathname.startsWith('/Gungbe-Yor/GIFs/') && !(await media.match(req.url))) {
          await media.put(req.url, await from.match(req)).catch(() => {});
        }
      }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

// -- Animated clips (GIFs/) --------------------------------------------------
// Video players ask for pieces of a file ("Range"), and a piece cannot be stored.
// These files are small, so fetch the whole one, keep it, and cut pieces from it.
const pause = (ms) => new Promise(r => setTimeout(r, ms));
const downloading = {};
const checked = new Set();
// Three tries, and only a complete file is ever kept or played. Requests for the same
// clip share one download.
const downloadClip = (key) => downloading[key] || (downloading[key] = (async () => {
  try {
    for (let i = 0; ; i++) {
      try {
        const res = await fetch(key, { cache: 'no-cache' });
        if (res.status === 404) return null;
        if (res.status !== 200) throw new Error('HTTP ' + res.status);
        const body = await res.arrayBuffer();
        const clip = new Response(body, { headers: { 'Content-Type': res.headers.get('Content-Type') || 'video/mp4', 'Content-Length': String(body.byteLength), 'ETag': res.headers.get('ETag') || '' } });
        await caches.open(MEDIA_CACHE).then(c => c.put(key, clip)).catch(() => {});
        return body;
      } catch (e) {
        if (i >= 2) throw e;
        await pause(700 * (i + 1));
      }
    }
  } finally { delete downloading[key]; }
})());
// Once per run, ask whether the file on the site has been replaced under the same name.
const refreshClip = async (key, hit) => {
  if (checked.has(key)) return;
  checked.add(key);
  try {
    const now = await fetch(key, { method: 'HEAD', cache: 'no-cache' });
    const tag = now.headers.get('ETag'), had = hit.headers.get('ETag');
    if (now.status === 200 && tag && had && tag !== had) await downloadClip(key);
  } catch (e) { /* offline: keep what we have */ }
};
const clipResponse = async (event, key) => {
  const hit = await caches.open(MEDIA_CACHE).then(c => c.match(key));
  let body, type = 'video/mp4';
  if (hit) {
    type = hit.headers.get('Content-Type') || type;
    event.waitUntil(refreshClip(key, hit));
    body = await hit.arrayBuffer();
  } else {
    const job = downloadClip(key);
    event.waitUntil(job.catch(() => {})); // finish and keep it even if she moves on
    body = await job;
    if (!body) return new Response(null, { status: 404 });
    if (/\.gif$/i.test(key)) type = 'image/gif';
  }
  const size = body.byteLength;
  const range = /^bytes=(\d*)-(\d*)$/.exec(event.request.headers.get('range') || '');
  if (!range || (!range[1] && !range[2])) return new Response(body, { headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  return new Response(body.slice(start, end + 1), {
    status: 206,
    headers: { 'Content-Type': type, 'Content-Range': 'bytes ' + start + '-' + end + '/' + size, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' },
  });
};

// -- Fetch -------------------------------------------------------------------
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // CDN libraries and the reading font: cache-first, they are versioned.
  if (url.hostname === 'unpkg.com' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))) {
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
  // Stills: the stored copy at once, and a fresh one fetched quietly for next time.
  if (url.pathname.startsWith('/Gungbe-Yor/art/') || url.pathname.startsWith('/Gungbe-Yor/voice/')) {
    event.respondWith((async () => {
      const media = await caches.open(MEDIA_CACHE);
      const hit = await media.match(key);
      const fresh = fetch(request).then(res => {
        if (res.status === 200) { const copy = res.clone(); event.waitUntil(media.put(key, copy).catch(() => {})); }
        return res;
      });
      if (!hit) return fresh;
      event.waitUntil(fresh.catch(() => {}));
      return hit;
    })());
    return;
  }
  if (url.pathname.startsWith('/Gungbe-Yor/GIFs/')) {
    event.respondWith(clipResponse(event, key));
    return;
  }
  event.respondWith(networkFirst(event, key, 4000));
});
