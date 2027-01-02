// ما بيفضل شغّال بعد ما الصفحة تتقفل: تنبيه بيوصل، وشل التطبيق اللي بيفتح من غير شبكة.
//
// The shell is cached, the live data is not. Every screen here reads the database under the
// visitor's session, so a cached page is a page from another moment — or another account on a
// shared phone. What is safe to keep is what never changes for a user: the offline page, the
// icons, the manifest, and the hashed build assets under /_next/static (a new build has new names,
// so a cached chunk is never a stale one).
const VERSION = "brandmind-shell-v1";
const SHELL = VERSION;

const PRECACHE = [
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

/** Paths whose files are content-addressed or immutable, so serving the cached copy is exact. */
const STATIC_PREFIXES = ["/_next/static/", "/fonts/", "/icons/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      // One file that 404s must not leave the app with no service worker at all.
      await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" })).catch(() => undefined)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== SHELL).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // The API answers live data under a session; a cached answer is the wrong answer.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(request));
    return;
  }
  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) || url.pathname === "/manifest.webmanifest") {
    event.respondWith(staticFirst(request));
  }
});

/** The screen of last resort: what shows when the network is gone and the cached copy is gone too. */
const OFFLINE_HTML =
  '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1"><title>مفيش اتصال</title></head>' +
  '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f8f9;' +
  'font-family:system-ui,sans-serif;color:#111">' +
  '<div style="max-width:340px;padding:28px;text-align:center;background:#fff;border:1px solid #e6e8ec;border-radius:16px">' +
  '<h1 style="margin:0 0 8px;font-size:20px">مفيش اتصال بالشبكة</h1>' +
  '<p style="margin:0;font-size:14px;color:#555;line-height:1.8">التطبيق شغّال، بس مفيش إنترنت في اللحظة دي.</p>' +
  "</div></body></html>";

/** A page: the network's answer, and the offline screen only when the network gave none. */
async function navigate(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const cache = await caches.open(SHELL);
    const offline = await cache.match("/offline");
    if (offline) return offline;
    // The cached screen is the good answer. This is the answer when even that is gone: a first load
    // that never reached the network, or a cache the browser evicted under storage pressure.
    return new Response(OFFLINE_HTML, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
}

/** A build asset: the cached copy, and the network fills the cache the first time. */
async function staticFirst(request) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response && response.ok) {
    cache.put(request, response.clone()).catch(() => undefined);
  }
  return response;
}

// The page is closed; this is what still listens. One push, one notification, and a click that
// opens the feed it came from.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = { title: "Brandmind", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Brandmind";
  const options = {
    body: data.body || "",
    dir: "rtl",
    lang: "ar",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: data.url || "/notifications" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/notifications";
  event.waitUntil(
    (async () => {
      // An app that is already open goes to the screen, not to a second copy of itself.
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of open) {
        if (new URL(client.url).pathname === target) return client.focus();
      }
      return self.clients.openWindow(target);
    })(),
  );
});
