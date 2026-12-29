// 마당 알림: 서버가 보낸 알림을 띄우고, 누르면 그 화면을 엽니다. 화면을 저장해 두는 일은 하지 않아요.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = {};
  try {
    m = e.data ? e.data.json() : {};
  } catch {
    // 내용을 못 읽어도 알림은 띄워야 해요. 아니면 브라우저가 허락을 거둬 갑니다
  }
  e.waitUntil(
    self.registration.showNotification(m.title || "마당", {
      body: m.body || "새 알림이 있어요",
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      lang: "ko",
      tag: m.tag,
      renotify: Boolean(m.tag),
      data: { href: m.href || "/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.href || "/notifications", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const [tab] = await self.clients.matchAll({ type: "window" });
      if (tab) {
        try {
          await tab.focus();
          await tab.navigate(url.href);
          return;
        } catch {
          // 옮길 수 없는 창이면 새로 열어요
        }
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
