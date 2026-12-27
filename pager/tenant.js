// ربط شاشات AK PAGER بحساب كل مطعم. من غير ?p= الشاشات بتشتغل كنموذج زي الأول.
const AKT = (() => {
  const URL_ = "https://rctcyqolelkovfvrzaqf.supabase.co", KEY = "sb_publishable_0XwRjDwnF-CyDaSHidlSsg_Mv27TW1e";
  const get = () => { try { return JSON.parse(localStorage.getItem("akt_session")); } catch (e) { return null; } };
  const put = s => { try { s ? localStorage.setItem("akt_session", JSON.stringify(s)) : localStorage.removeItem("akt_session"); } catch (e) {} };
  async function req(path, body, token) {
    const r = await fetch(URL_ + path, { method: "POST", cache: "no-store", headers: { apikey: KEY, "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) }, body: JSON.stringify(body || {}) });
    const t = await r.text(), d = t ? JSON.parse(t) : null;
    if (!r.ok) throw Object.assign(new Error(d?.message || d?.msg || d?.error_description || "error"), { status: r.status });
    return d;
  }
  const email = u => { u = String(u).trim().toLowerCase(); if (!/^[a-z0-9._-]{3,30}$/.test(u)) throw new Error("bad_user"); return u + "@akpager.app"; };
  const pack = d => ({ token: d.access_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in - 60) * 1000 });
  async function login(u, password) { put(pack(await req("/auth/v1/token?grant_type=password", { email: email(u), password }))); }
  // حساب جديد من غير ما يغيّر الدخول الحالي
  async function signup(u, password) { const d = await req("/auth/v1/signup", { email: email(u), password }); if (!d?.access_token) throw new Error("confirm_on"); return pack(d); }
  async function token() {
    let s = get(); if (!s) throw new Error("login");
    if (Date.now() > s.exp) { try { s = pack(await req("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh })); put(s); } catch (e) { if (e.status === 400) put(null); throw e; } }
    return s.token;
  }
  const rpc = async (fn, args) => req("/rest/v1/rpc/" + fn, args, await token());
  const open = (fn, args) => req("/rest/v1/rpc/" + fn, args);
  const push = async body => fetch(URL_ + "/functions/v1/akp-push", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  // تغيير باسورد الحساب الحالي: بنتأكد من القديم الأول
  async function password(old, neu) {
    const u = JSON.parse(atob((await token()).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email.split("@")[0];
    await login(u, old);
    const r = await fetch(URL_ + "/auth/v1/user", { method: "PUT", headers: { apikey: KEY, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify({ password: neu }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.msg || d.message || "error"); }
  }
  return { password, login, signup, rpc, open, push, as: (s, fn, args) => req("/rest/v1/rpc/" + fn, args, s.token), use: put, logged: () => !!get(), logout: () => put(null) };
})();

(() => {
  const code = (new URLSearchParams(location.search).get("p") || "").replace(/[^a-f0-9]/g, "").slice(0, 8);
  if (!code || typeof AKDB === "undefined") return;
  // ذاكرة منفصلة لكل مطعم على نفس الجهاز
  for (const s of [Storage.prototype]) { const g = s.getItem, w = s.setItem, k = x => /^akp_(live|brand|rate|ack)/.test(x) ? x + "@" + code : x;
    s.getItem = function (x) { return g.call(this, k(x)); }; s.setItem = function (x, v) { return w.call(this, k(x), v); }; }
  const staff = /(cashier|owner)(\.html)?$/.test(location.pathname);
  if (staff && !AKT.logged()) location.replace("./pager/app.html");
  let settings = {};
  const brand = (name, s) => { settings = { ...s, name: s?.name || name }; try { localStorage.setItem("akp_brand", JSON.stringify(settings)); } catch (e) {} AKDB.apply(); };
  async function sync() {
    try {
      let rows;
      if (staff) rows = await AKT.rpc("akp2_live");
      else { const d = await AKT.open("akp2_public", { p_code: code }); if (!d) throw new Error("none"); rows = d.orders; if (JSON.stringify({ ...d.settings, name: d.settings?.name || d.name }) !== JSON.stringify(settings)) brand(d.name, d.settings); }
      const day = new Date().setHours(0, 0, 0, 0), t = rows.filter(x => !x.done_at || Date.parse(x.created_at) >= day);
      const S = { orders: t.filter(x => !x.done_at).map(x => ({ id: x.id, n: x.num, at: Date.parse(x.created_at), ready: x.ready_at ? Date.parse(x.ready_at) : 0 })),
        served: t.filter(x => x.done_at).length, times: t.filter(x => x.ready_at).map(x => (Date.parse(x.ready_at) - Date.parse(x.created_at)) / 60000),
        ratings: t.filter(x => x.rating != null).map(x => x.rating), hours: t.reduce((h, x) => { const k = new Date(x.created_at).getHours(); h[k] = (h[k] || 0) + 1; return h; }, {}) };
      try { localStorage.setItem("akp_live", JSON.stringify(S)); } catch (e) {}
      dispatchEvent(new CustomEvent("akp", { detail: S }));
    } catch (e) { if (staff && !AKT.logged()) location.replace("./pager/app.html"); dispatchEvent(new CustomEvent("akp-offline")); }
  }
  async function start() {
    if (staff) { try { const me = await AKT.rpc("akp2_me"); if (me.place?.code !== code || (me.role !== "owner" && /owner(\.html)?$/.test(location.pathname))) return location.replace("./pager/app.html"); brand(me.place.name, me.place.settings); } catch (e) {} }
    else AKDB.apply();
    if (/cashier(\.html)?$/.test(location.pathname)) AKT.push().catch(() => {});
    sync(); setInterval(sync, 3000); addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
  }
  // إشعارات الزبون: بيتطلب الإذن لما يدوس «تابع طلبي»
  if (/customer(\.html)?$/.test(location.pathname) && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    let sent = 0, busy = false;
    const bytes = k => Uint8Array.from(atob(k.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
    async function subscribe() {
      const n = parseInt(new URLSearchParams(location.search).get("n"), 10);
      if (busy || !n || Notification.permission !== "granted") return;
      busy = true;
      try {
        const o = JSON.parse(localStorage.getItem("akp_live"))?.orders.find(x => x.n === n);
        if (o && o.id !== sent) {
          const key = await AKT.open("akp2_push_key");
          if (key) {
            const reg = await navigator.serviceWorker.register("./pager/push-sw.js");
            if (!reg.active) await new Promise((ok, no) => { const w = reg.installing || reg.waiting; w.addEventListener("statechange", () => { if (w.state === "activated") ok(); if (w.state === "redundant") no(); }); });
            const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
            await AKT.open("akp2_subscribe", { p_code: code, p_id: o.id, p_sub: sub.toJSON(), p_url: location.pathname + location.search });
            sent = o.id;
          }
        }
        const e = document.getElementById("eta");
        if (o && o.id === sent && !o.ready && e) e.textContent = "هيوصلك إشعار حتى لو قفلت الشاشة";
      } catch (x) {}
      busy = false;
    }
    addEventListener("DOMContentLoaded", () => {
      document.getElementById("go")?.addEventListener("click", () => Notification.requestPermission().then(subscribe));
      document.getElementById("ok")?.addEventListener("click", () => { if (sent) AKT.open("akp2_ack", { p_code: code, p_id: sent }).catch(() => {}); });
    });
    addEventListener("akp", () => setTimeout(subscribe));
  }
  const list = k => AKT.open("akp2_extras_list", { p_code: code, p_kind: k });
  addEventListener("DOMContentLoaded", () => { const d = document.getElementById("demo"); if (d) d.hidden = true;
    document.querySelectorAll("header small").forEach(e => e.textContent = e.textContent.replace(" · نموذج", "")); });
  addEventListener("akp-brand", () => document.querySelectorAll("header small").forEach(e => queueMicrotask(() => e.textContent = e.textContent.replace(" · نموذج", ""))));
  Object.assign(AKDB, { start, sync,
    top: list, cheers: () => list(9),
    addScore: (g, name, val) => AKT.open("akp2_extra_add", { p_code: code, p_kind: g, p_name: name, p_val: val }),
    cheer: val => AKT.open("akp2_extra_add", { p_code: code, p_kind: 9, p_name: "", p_val: val }),
    rate: (id, v) => AKT.open("akp2_rate", { p_code: code, p_id: id, p_v: v }),
    saveBrand: data => AKT.rpc("akp2_save", { p_settings: data }),
    add: n => AKT.rpc("akp2_add", { p_num: n }).catch(e => { if (e.message === "duplicate") e.status = 409; if (e.message === "expired") alert("الاشتراك انتهى، كلّم AK PAGER للتجديد"); throw e; }),
    ready: id => AKT.rpc("akp2_mark", { p_id: id, p_what: "ready" }).then(() => { AKT.push({ order_id: id }).catch(() => {}); }),
    done: id => AKT.rpc("akp2_mark", { p_id: id, p_what: "done" }),
    link: page => new URL(page + "?p=" + code, location.href).href });
})();
