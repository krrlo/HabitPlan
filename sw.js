const CACHE = 'game-hub-v48';
const FILES = [
  './', './index.html', './hub.css', './retro.css', './hub.js', './manifest.webmanifest',
  './js/config.js', './js/backend.js', './js/games.js', './js/space.js', './js/avatar.js', './js/profile.js', './js/challenge.js', './js/sound.js', './js/gamekit.js', './js/shell.js', './js/buddy.js',
  './games/pig/index.html', './games/pig/style.css', './games/pig/game.js',
  './games/sewing/index.html', './games/sewing/style.css', './games/sewing/game.js',
  './games/carpet/index.html', './games/carpet/style.css', './games/carpet/game.js',
  './games/escape/index.html', './games/escape/style.css', './games/escape/game.js', './games/escape/themes.js',
  './games/bungeo/index.html', './games/bungeo/style.css', './games/bungeo/game.js',
  './games/symmetry/index.html', './games/symmetry/style.css', './games/symmetry/game.js',
  './games/devil/index.html', './games/devil/style.css', './games/devil/game.js', './games/devil/levels.js',
  './games/twist/index.html', './games/twist/style.css', './games/twist/game.js', './games/twist/puzzles.js',
  './games/stop10/index.html', './games/stop10/style.css', './games/stop10/game.js',
  './games/order/index.html', './games/order/style.css', './games/order/game.js',
  './games/tower/index.html', './games/tower/style.css', './games/tower/game.js',
  './games/runaway/index.html', './games/runaway/style.css', './games/runaway/game.js', './games/runaway/runaway.css',
  './games/ports/index.html', './games/ports/ports.css', './games/ports/game.js', './games/ports/ports.js',
  './games/pottery/index.html', './games/pottery/style.css', './games/pottery/game.js',
  './games/office/index.html', './games/office/style.css', './games/office/game.js',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// 우리 사이트 파일만 다룬다. Supabase 같은 외부 요청(로그인, 점수)은 캐시하지 않고 그대로 통과.
// 네트워크 우선, 실패하면 캐시 (수정 내용이 바로 반영되고 오프라인에서도 열림)
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req))
  );
});
