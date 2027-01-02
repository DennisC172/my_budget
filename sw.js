/* Keeps the app's own files on the iPhone, so that it opens without internet. It never sees the budget or the key.
   tools/build.py puts a new name here with each new version of the app. */
const KEEP = "my-budget-2027-01-02-1f2857", FILES = ["./", "icon.png", "manifest.webmanifest", "pdftext.js"];

self.addEventListener("install", e => e.waitUntil((async () => {
  const kept = await caches.open(KEEP);
  await kept.addAll(FILES.map(file => new Request(file, {cache: "reload"})));
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("my-budget-") && name !== KEEP) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", e => {
  const {request} = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return; // Google's answers are not kept here
  e.respondWith((async () => {
    const kept = await caches.open(KEEP);
    return await kept.match(request.mode === "navigate" ? "./" : request) ?? fetch(request);
  })());
});
