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
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    data: { url: data.url || "/notifications" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/notifications";
  event.waitUntil(self.clients.openWindow(url));
});
