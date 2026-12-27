// إشعار «طلبك جاهز» وهو قافل الصفحة
const API = "https://rctcyqolelkovfvrzaqf.supabase.co/rest/v1/rpc/akp2_ack", KEY = "sb_publishable_0XwRjDwnF-CyDaSHidlSsg_Mv27TW1e";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification("🔔 طلبك رقم " + (d.num || "") + " جاهز!", {
    body: "دوس هنا علشان توقّف الرنة", tag: "akp-" + d.id, renotify: true, requireInteraction: true,
    vibrate: [600, 200, 600, 200, 600, 200, 600], icon: "logo.png", lang: "ar", dir: "rtl", data: d }));
});
self.addEventListener("notificationclick", e => {
  const d = e.notification.data || {};
  e.notification.close();
  e.waitUntil((async () => {
    const u = new URL(d.url || "./", self.location.origin);
    if (u.origin !== self.location.origin) return;
    const code = u.searchParams.get("p");
    const open = clients.openWindow(u.href);
    await Promise.all([open, fetch(API, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_code: code, p_id: d.id }) }).catch(() => {})]);
  })());
});
