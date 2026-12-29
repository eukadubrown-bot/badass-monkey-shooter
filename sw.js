// Aumente a versão a cada publicação. Rede primeiro: com internet, a versão nova aparece na hora;
// sem internet, vale a última cópia guardada.
const VERSAO = 1;
const PREFIXO = 'badass-monkey-'; // há outros jogos nesta mesma origem: só mexemos nos nossos caches
const CACHE = PREFIXO + 'v' + VERSAO;
const ARQUIVOS = [
  './', 'estilo.css', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'assets/titan.woff2', 'assets/baloo.woff2',
  'vendor/three.module.min.js', 'vendor/addons/BufferGeometryUtils.js',
  'js/config.js', 'js/jogo.js', 'js/entrada.js', 'js/camera.js', 'js/inimigos.js',
  'js/personagens.js', 'js/mundo.js', 'js/armas.js', 'js/som.js', 'js/painel.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Um arquivo que falhe não impede a instalação; ele entra no cache quando for pedido.
    await Promise.allSettled(ARQUIVOS.map((a) => cache.add(new Request(a, { cache: 'no-cache' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((n) => n.startsWith(PREFIXO) && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const pedido = e.request, url = new URL(pedido.url);
  if (pedido.method !== 'GET' || url.origin !== location.origin || pedido.headers.has('range')) return;
  e.respondWith((async () => {
    try {
      // 'no-cache' confere com o servidor antes de usar a cópia do navegador (o GitHub Pages guarda por 10 min).
      const resposta = await fetch(pedido.url, { cache: 'no-cache', credentials: 'same-origin' });
      if (resposta.ok) {
        const copia = resposta.clone();
        e.waitUntil(caches.open(CACHE).then((c) => c.put(pedido, copia)).catch(() => {}));
      }
      return resposta;
    } catch {
      const cache = await caches.open(CACHE);
      return (await cache.match(pedido, { ignoreSearch: true }))
        || (pedido.mode === 'navigate' && (await cache.match('./')))
        || Response.error();
    }
  })());
});
