// Shows alerts and opens the right page. It needs no Firebase settings: the browser delivers the push by itself.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let sent = {};
  try { sent = event.data?.json() ?? {}; } catch { /* shown with the default text */ }
  const { title, body, link, tag } = { ...sent.notification, ...sent.data };
  event.waitUntil(self.registration.showNotification(title || "Flood alert for Chitral", {
    body: body || "Open the site to see which valley is affected.",
    icon: "/icon-192x192.png",
    badge: "/icon-192x192.png",
    tag: tag || "sentinel-chitral",
    renotify: true,
    requireInteraction: true,
    data: { link: link || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || "/", self.location.origin);
  event.waitUntil(self.clients.openWindow(url.origin === self.location.origin ? url.href : self.location.origin));
});
