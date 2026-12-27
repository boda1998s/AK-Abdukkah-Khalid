// ربط AK PAGER بقاعدة البيانات. المفتاح ده عام (publishable) وصلاحياته من سياسات الجدول.
const AKDB = (() => {
  const BASE = "https://rctcyqolelkovfvrzaqf.supabase.co/rest/v1/akp_orders";
  const KEY = "sb_publishable_0XwRjDwnF-CyDaSHidlSsg_Mv27TW1e";
  const ICONS = ["🍗", "☕", "🍕", "🍔", "🌯", "🍦"];
  const SETTINGS = BASE.replace("akp_orders", "akp_settings") + "?id=eq.1";
  const brand = () => { try { return JSON.parse(localStorage.getItem("akp_brand")) || {}; } catch (e) { return {}; } };
  const icon = (b, k) => ICONS.includes(b[k]) ? b[k] : k === "stamp" ? "☕" : "🍗";
  // تطبيق شكل المطعم على الشاشة المفتوحة
  function apply() {
    const b = brand();
    if (/^#[0-9a-f]{6}$/i.test(b.color)) document.documentElement.style.setProperty("--brand", b.color);
    if (b.name) document.querySelector("header b").textContent = b.name;
    if (String(b.logo || "").startsWith("data:image/")) {
      let i = document.getElementById("brandlogo");
      if (!i) { i = new Image(); i.id = "brandlogo"; i.alt = ""; i.style.cssText = "width:46px;height:46px;border-radius:14px;object-fit:cover;background:#fff;flex:none"; const h = document.querySelector("header div"); h.style.marginInlineEnd = "auto"; h.before(i); }
      i.src = b.logo;
    }
    document.querySelectorAll("[data-icon]").forEach(e => e.textContent = icon(b, e.dataset.icon));
    dispatchEvent(new CustomEvent("akp-brand", { detail: b }));
  }
  async function loadBrand() {
    try {
      const [row] = await call("", "GET", null, SETTINGS);
      if (row && Object.keys(row.data).length) localStorage.setItem("akp_brand", JSON.stringify(row.data));
    } catch (e) {}
    apply();
  }
  async function call(query, method = "GET", body, url = BASE) {
    const r = await fetch(url + query, { method, cache: "no-store", headers: { apikey: KEY, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error("db " + r.status), { status: r.status });
    return method === "GET" ? r.json() : null;
  }
  async function sync() {
    const day = new Date(); day.setHours(0, 0, 0, 0);
    try {
      const rows = await call(`?select=*&or=(done_at.is.null,created_at.gte.${day.toISOString()})&order=created_at.asc`);
      const S = {
        orders: rows.filter(x => !x.done_at).map(x => ({ id: x.id, n: x.num, at: Date.parse(x.created_at), ready: x.ready_at ? Date.parse(x.ready_at) : 0 })),
        served: rows.filter(x => x.done_at).length,
        times: rows.filter(x => x.ready_at).map(x => (Date.parse(x.ready_at) - Date.parse(x.created_at)) / 60000),
        ratings: rows.filter(x => x.rating != null).map(x => x.rating),
        hours: rows.reduce((h, x) => { const k = new Date(x.created_at).getHours(); h[k] = (h[k] || 0) + 1; return h; }, {})
      };
      try { localStorage.setItem("akp_live", JSON.stringify(S)); } catch (e) {}
      dispatchEvent(new CustomEvent("akp", { detail: S }));
    } catch (e) { dispatchEvent(new CustomEvent("akp-offline")); }
  }
  return {
    sync, ICONS, icon, apply,
    saveBrand: data => call("", "PATCH", { data }, SETTINGS),
    start() { apply(); loadBrand(); setInterval(loadBrand, 60000); sync(); setInterval(sync, 3000); addEventListener("visibilitychange", () => { if (!document.hidden) sync(); }); },
    rate: (id, v) => call(`?id=eq.${id}`, "PATCH", { rating: v }),
    add: n => call("", "POST", { num: n }),
    ready: id => call(`?id=eq.${id}`, "PATCH", { ready_at: new Date().toISOString() }),
    done: id => call(`?id=eq.${id}`, "PATCH", { done_at: new Date().toISOString() })
  };
})();
