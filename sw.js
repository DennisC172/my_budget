// Keeps the whole app on the device. Raise the number of APP when any app file changes, and of a model cache only when its files change.
const APP = 'wardrobe-app-31';
const APP_FILES = ['./', 'app.css', 'js/app.js', 'js/db.js', 'js/zip.js', 'js/backup.js', 'js/color.js', 'js/cutout.js', 'js/cutout-worker.js', 'js/outfit.js', 'js/complete.js', 'js/draw.js', 'js/real.js', 'js/realparts.js', 'js/mannequin.js', 'js/jewelry.js', 'js/jewelparts.js', 'js/recommend.js', 'js/advice.js', 'js/outfitcard.js', 'js/colorscreen.js', 'js/colorideas.js', 'js/wada.js', 'js/wadacolors.js', 'js/dressing.js', 'js/menu.js', 'js/startpage.js', 'js/looks.js', 'js/style.js', 'js/looks-table.js', 'js/theory.js', 'js/stylepanel.js', 'js/taste.js', 'js/types.js', 'js/picker.js', 'js/pictures.js', 'js/learn.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/types.webp'];
const isCode = f => /(\/|\.(js|css))$/.test(f), CODE = '9983a463';
const MODELS = {
  'model-1': ['vendor/ort.wasm.min.mjs', 'vendor/ort-wasm-simd-threaded.mjs', 'vendor/ort-wasm-simd-threaded.wasm', 'models/u2netp.onnx'],
  'outfit-1': ['models/clothes.onnx.part0', 'models/clothes.onnx.part1'],
  'real-male-body-b3061024': ['real/male-body.pack'],
  'real-female-body-4b677c52': ['real/female-body.pack'],
  'real-male-t-shirts-239ab8f4': ['real/male-t-shirts.pack'],
  'real-male-knitwear-50c43332': ['real/male-knitwear.pack'],
  'real-male-shorts-227904c9': ['real/male-shorts.pack'],
  'real-male-shirts-803b6a68': ['real/male-shirts.pack'],
  'real-male-short-sleeve-shirts-983652d0': ['real/male-short-sleeve-shirts.pack'],
  'real-male-jeans-a8d45b0c': ['real/male-jeans.pack'],
  'real-male-trousers-e79f0e59': ['real/male-trousers.pack'],
  'real-male-denim-jackets-f5a5458f': ['real/male-denim-jackets.pack'],
  'real-male-military-jackets-b7f696bd': ['real/male-military-jackets.pack'],
  'real-male-bomber-jackets-626dfd06': ['real/male-bomber-jackets.pack'],
  'real-male-leather-jackets-508022e8': ['real/male-leather-jackets.pack'],
  'real-male-light-jackets-9ae48587': ['real/male-light-jackets.pack'],
  'real-male-sports-jackets-11d9a311': ['real/male-sports-jackets.pack'],
  'real-male-cardigans-b9de04ad': ['real/male-cardigans.pack'],
  'real-male-tailored-bce0f62c': ['real/male-tailored.pack'],
  'real-male-coats-d18b1274': ['real/male-coats.pack'],
  'real-male-warm-jackets-e111e27d': ['real/male-warm-jackets.pack'],
  'real-male-shoes-f2ffb2fd': ['real/male-shoes.pack'],
  'real-male-bags-38b45f28': ['real/male-bags.pack'],
  'real-male-hats-b1bac1eb': ['real/male-hats.pack'],
  'real-male-scarves-cac4dc05': ['real/male-scarves.pack'],
  'real-female-t-shirts-7017ea6d': ['real/female-t-shirts.pack'],
  'real-female-knitwear-8a3ed6d4': ['real/female-knitwear.pack'],
  'real-female-shorts-a2d7ff01': ['real/female-shorts.pack'],
  'real-female-shirts-ec9a7dec': ['real/female-shirts.pack'],
  'real-female-short-sleeve-shirts-a7df3ed6': ['real/female-short-sleeve-shirts.pack'],
  'real-female-jeans-fe553871': ['real/female-jeans.pack'],
  'real-female-trousers-1682ee65': ['real/female-trousers.pack'],
  'real-female-denim-jackets-1a5faeab': ['real/female-denim-jackets.pack'],
  'real-female-military-jackets-0735e1fe': ['real/female-military-jackets.pack'],
  'real-female-bomber-jackets-b150b7f7': ['real/female-bomber-jackets.pack'],
  'real-female-leather-jackets-28410a89': ['real/female-leather-jackets.pack'],
  'real-female-light-jackets-552f3e7c': ['real/female-light-jackets.pack'],
  'real-female-sports-jackets-20a8c9da': ['real/female-sports-jackets.pack'],
  'real-female-cardigans-da0cdb6d': ['real/female-cardigans.pack'],
  'real-female-tailored-9f434fdc': ['real/female-tailored.pack'],
  'real-female-coats-ac4998cb': ['real/female-coats.pack'],
  'real-female-warm-jackets-2226b310': ['real/female-warm-jackets.pack'],
  'real-female-shoes-85554cf1': ['real/female-shoes.pack'],
  'real-female-hats-ef003828': ['real/female-hats.pack'],
  'real-female-scarves-76551749': ['real/female-scarves.pack'],
  'real-female-bags-d5daac05': ['real/female-bags.pack'],
  'jewelry-8265ebca': ['real/jewelry.pack'],
};
/** The first 8 characters of the SHA-256 of some bytes, as at the end of the names in MODELS. */
async function hashOf(bytes) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 4)].map(b => b.toString(16).padStart(2, '0')).join(''); }
const wanted = name => name.match(/-([0-9a-f]{8})$/)?.[1];
const tell = async m => { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(m); };
/** Nothing is kept that isn't exactly the file this version was made with: an upload to the website can arrive only in part. The version before stays in use until everything fits. */
async function incomplete(files) { await tell({ incomplete: files.length }); throw new Error(`not online yet, or an older one: ${files.join(', ')}`); }
/** Saves the large files one by one. What has arrived stays, so an interrupted download goes on where it stopped. A wrong file that an earlier version kept is replaced. The open app is told how far it is. */
async function saveModels() {
  const missing = [], wrong = [];
  for (const [name, files] of Object.entries(MODELS)) for (const f of files) { const hit = await (await caches.open(name)).match(f); if (!hit || wanted(name) && await hashOf(await hit.arrayBuffer()) !== wanted(name)) missing.push([name, f]); }
  for (let i = 0; i < missing.length; i++) {
    const [name, f] = missing[i]; await tell({ saved: i, files: missing.length });
    for (let tries = 1; ; tries++) {
      try {
        const r = await fetch(f, { cache: 'no-cache' }); if (r.status === 404) { wrong.push(f); break; } if (!r.ok) throw new Error(`${f}: ${r.status}`);
        const keep = wanted(name) && r.clone(); if (keep && await hashOf(await r.arrayBuffer()) !== wanted(name)) { wrong.push(f); break; } await (await caches.open(name)).put(f, keep || r); break;
      } catch (e) { const full = e.name === 'QuotaExceededError'; if (full) await tell({ full }); if (full || tries === 3) throw e; await new Promise(r => setTimeout(r, tries * 1500)); }
    }
  }
  if (wrong.length) await incomplete(wrong);
}
/** Saves the app itself. CODE covers the program files together, in the order of APP_FILES; tests/stamp.mjs writes it. */
async function saveApp() {
  // Every body is read at once: a browser opens only a few connections, and unread answers would block the rest
  const got = await Promise.all(APP_FILES.map(async f => { const r = await fetch(f, { cache: 'reload' }); if (!r.ok && r.status !== 404) throw new Error(`${f}: ${r.status}`); const keep = r.clone(); return [f, keep, await r.arrayBuffer()]; })), gone = got.filter(([, r]) => !r.ok).map(([f]) => f); if (gone.length) await incomplete(gone);
  const code = await Promise.all(got.filter(([f]) => isCode(f)).map(([, , bytes]) => hashOf(bytes))); if (await hashOf(new TextEncoder().encode(code.join())) !== CODE) await incomplete(['program files']);
  const cache = await caches.open(APP); for (const [f, r] of got) await cache.put(f, r);
}
self.addEventListener('install', e => e.waitUntil((async () => { await saveModels(); await saveApp(); await self.skipWaiting(); })()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Other sites at the same address share this list, so only this app's own old versions are removed. Before version 6 they were named app-1 to app-5.
  for (const k of await caches.keys()) if (k !== APP && !(k in MODELS) && /^(wardrobe-app-\d+|app-[1-5]|(real|jewelry)-[\w-]+)$/.test(k)) await caches.delete(k);
  await self.clients.claim();
})()));
async function stored(request) {
  for (const name of [APP, ...Object.keys(MODELS)]) { const hit = await (await caches.open(name)).match(request, { ignoreSearch: true }); if (hit) return hit; }
}
self.addEventListener('fetch', e => {
  // Nothing in this app needs another site, so any attempt to reach one is refused. This also covers the model worker, which the page's own policy does not.
  if (new URL(e.request.url).origin !== location.origin) { e.respondWith(Response.error()); return; }
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => (await stored(e.request.mode === 'navigate' ? './' : e.request)) ?? fetch(e.request))());
});
