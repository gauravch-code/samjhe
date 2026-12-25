// Runs in the background of the doctor's browser. It shows an alert, and opens the question when tapped.
"use strict";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("push", (event) => {
  let news = { title: "Samjhe?", body: "", question: "" };
  try { news = event.data.json(); } catch { /* phones insist that every alert shows something */ }
  event.waitUntil(self.registration.showNotification(news.title, {
    body: news.body, tag: news.question || "alerts-on", renotify: true, data: { question: news.question },
    icon: "/static/icons/icon-192.png", badge: "/static/icons/badge-96.png",
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { question } = event.notification.data ?? {};
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const page = pages.find((one) => new URL(one.url).pathname === "/doctor");
    if (page) { page.postMessage({ question }); return page.focus(); }
    // The page finds the doctor's own link on this phone. Only the question's number is in the address.
    return self.clients.openWindow(question ? `/doctor#q=${question}` : "/doctor");
  })());
});
