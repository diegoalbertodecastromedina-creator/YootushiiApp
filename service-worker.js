/* YootushiiApp Web Push worker. No application cache: this worker only handles push events. */
"use strict";

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", event => {
  if (!event.data) return;
  event.waitUntil((async () => {
    let payload;
    try { payload = event.data.json(); }
    catch (_) { payload = { body: event.data.text() }; }
    if (payload.type !== "incoming-call" || !payload.callId) return;

    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const focused = windows.find(client => client.visibilityState === "visible" && client.focused);
    if (focused) {
      focused.postMessage({ type: "YOOTUSHII_INCOMING_CALL", callId: payload.callId });
      return;
    }

    await self.registration.showNotification(payload.title || "Llamada entrante · YootushiiApp", {
      body: payload.body || "Alguien te está llamando.",
      icon: new URL("./logo.svg", self.registration.scope).href,
      badge: new URL("./logo.svg", self.registration.scope).href,
      tag: "yootushii-call-" + payload.callId,
      renotify: true,
      requireInteraction: true,
      vibrate: [350, 180, 350, 180, 600],
      actions: [
        { action: "answer", title: "Contestar" },
        { action: "reject", title: "Rechazar" }
      ],
      data: { callId: payload.callId, action: "answer" }
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const data = event.notification.data || {};
  if (!data.callId) return;
  const action = event.action === "reject" ? "reject" : "answer";
  const target = new URL("./chat.html", self.registration.scope);
  target.searchParams.set("incomingCall", data.callId);
  target.searchParams.set("callAction", action);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const appWindow = windows.find(client => client.url.startsWith(self.registration.scope));
    if (appWindow) {
      const navigated = await appWindow.navigate(target.href);
      if (navigated) await navigated.focus();
      else await appWindow.focus();
      return;
    }
    await self.clients.openWindow(target.href);
  })());
});
