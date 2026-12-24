// Offline support: the game shell is fetched fresh when online and served from cache otherwise.
const V = 'moto-__BUILD__',
  CORE = [
    './',
    'index.html',
    'manifest.webmanifest',
    'src/style.css',
    'src/main.js',
    'src/game.js',
    'src/menu.js',
    'src/scene.js',
    'src/settings.js',
    'src/session.js',
    'src/show.js',
    'src/results.js',
    'src/theatre.js',
    'src/mix.js',
    'src/meter.js',
    'src/world.js',
    'src/race.js',
    'src/rewind.js',
    'src/pacing.js',
    'src/bike.js',
    'src/advice.js',
    'src/track.js',
    'src/pilot.js',
    'src/replay.js',
    'src/input.js',
    'src/tilt.js',
    'src/hud.js',
    'src/icons.js',
    'src/store.js',
    'src/version.js',
    'src/miles.js',
    'src/dares.js',
    'src/ghost.js',
    'src/coach.js',
    'src/garage.js',
    'src/makes.js',
    'src/field.js',
    'src/laps.js',
    'src/ui.js',
    'src/classes.js',
    'src/corners.js',
    'src/circuit.js',
    'src/school.js',
    'src/calendar.js',
    'src/records.js',
    'src/audio/audio.js',
    'src/audio/engine-core.js',
    'src/audio/engine-worklet.js',
    'src/audio/params.js',
    'src/audio/knocks.js',
    'src/audio/ride-core.js',
    'src/audio/ride-worklet.js',
    'src/gfx/bikemesh.js',
    'src/gfx/ridermesh.js',
    'src/gfx/bodywork.js',
    'src/gfx/livery.js',
    'src/gfx/bikeview.js',
    'src/gfx/common.js',
    'src/gfx/fx.js',
    'src/gfx/land.js',
    'src/gfx/pack.js',
    'src/gfx/looks.js',
    'src/gfx/roadmap.js',
    'src/gfx/casts.js',
    'src/gfx/pose.js',
    'src/gfx/podium.js',
    'src/gfx/builder.js',
    'src/gfx/landmarks.js',
    'src/gfx/props.js',
    'src/gfx/sky.js',
    'src/gfx/teams.js',
    'src/gfx/themes.js',
    'vendor/three.min.js',
    'assets/noise.webp',
    'assets/turf.webp',
    'assets/trees.webp',
    'assets/crowd.webp',
    'assets/fonts/bc-500-normal.woff2',
    'assets/fonts/bc-600-normal.woff2',
    'assets/fonts/bc-700-italic.woff2',
    'icons/icon.svg',
    'icons/icon-192.png',
    'src/data/tracks/index.json',
    ...[
      'mugello',
      'catalunya',
      'spielberg',
      'portimao',
      'cota',
      'silverstone',
      'sepang',
      'lusail',
      'spa',
      'istanbul',
      'montreal',
      'interlagos',
      'monza',
      'estoril',
      'imola',
      'magnycours',
      'zandvoort',
      'nurburgring',
      'kyalami',
      'watkinsglen',
      'suzuka',
      'ricard',
      'shanghai',
      'rio',
    ].map(t => `src/data/tracks/${t}.json`),
  ];
self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(V)
      .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(k => Promise.all(k.filter(n => n.startsWith('moto-') && n !== V).map(n => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes('/version.json')) return; // always from the site itself
  e.respondWith(
    caches
      .open(V)
      .then(async c => {
        const hit = await c.match(e.request, { ignoreSearch: true });
        if (hit) return hit;
        const r = await fetch(e.request);
        return r;
      })
      .catch(() => caches.match('index.html')),
  );
});
