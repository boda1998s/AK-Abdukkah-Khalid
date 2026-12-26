// ربط AK PAGER بقاعدة البيانات. المفتاح ده عام (publishable) وصلاحياته من سياسات الجدول.
const AKDB = (() => {
  const BASE = "https://rctcyqolelkovfvrzaqf.supabase.co/rest/v1/akp_orders";
  const KEY = "sb_publishable_0XwRjDwnF-CyDaSHidlSsg_Mv27TW1e";
  async function call(query, method = "GET", body) {
    const r = await fetch(BASE + query, { method, cache: "no-store", headers: { apikey: KEY, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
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
    sync,
    start() { sync(); setInterval(sync, 3000); addEventListener("visibilitychange", () => { if (!document.hidden) sync(); }); },
    rate: (id, v) => call(`?id=eq.${id}`, "PATCH", { rating: v }),
    add: n => call("", "POST", { num: n }),
    ready: id => call(`?id=eq.${id}`, "PATCH", { ready_at: new Date().toISOString() }),
    done: id => call(`?id=eq.${id}`, "PATCH", { done_at: new Date().toISOString() })
  };
})();
