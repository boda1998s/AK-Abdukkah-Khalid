// بيانات نماذج العرض (محلية على الجهاز)
const AKDB = (() => {
  const BASE = "local/orders";
  const ICONS = ["🍗", "☕", "🍕", "🍔", "🌯", "🍦"];
  // نوع المطعم: العلامة + الختم + اللعبة + منيو تجريبي
  const TYPES = {
    broast: { label: "بروست وكافيه", icon: "🍗", stamp: "☕", game: "🐥", title: "صيد الكتكوت", hint: "دوس على الكتكوت قبل ما يهرب", menu: [["🍗","قطعة بروست",60],["🍟","بطاطس",35],["🥗","كول سلو",25],["🧋","آيس كوفي",70]] },
    cafe: { label: "كافيه", icon: "☕", stamp: "☕", game: "🫘", title: "صيد الحبوب", hint: "دوس على حبة البن قبل ما تهرب", menu: [["🍰","تشيز كيك",95],["🥐","كرواسون",45],["🍪","كوكيز",40],["🥛","لاتيه",75]] },
    pizza: { label: "بيتزا", icon: "🍕", stamp: "🍕", game: "🍅", title: "صيد الطماطم", hint: "دوس على الطماطماية قبل ما تهرب", menu: [["🍕","مارجريتا",110],["🧀","أطراف جبنة",35],["🍟","بطاطس",35],["🥤","مشروب",25]] },
    burger: { label: "برجر", icon: "🍔", stamp: "🍔", game: "🐮", title: "صيد العجل", hint: "دوس على العجل قبل ما يهرب", menu: [["🍔","برجر لحمة",130],["🍟","بطاطس",35],["🧅","حلقات بصل",45],["🥤","مشروب",25]] },
    shawarma: { label: "شاورما", icon: "🌯", stamp: "🌯", game: "🧄", title: "صيد التوم", hint: "دوس على التومة قبل ما تهرب", menu: [["🌯","سندوتش شاورما",70],["🍽️","وجبة عربي",140],["🧄","تومية",15],["🥤","مشروب",25]] },
    sweets: { label: "حلويات", icon: "🍦", stamp: "🍦", game: "🍓", title: "صيد الفراولة", hint: "دوس على الفراولة قبل ما تهرب", menu: [["🍨","آيس كريم",45],["🧇","وافل",80],["🥞","ميني بان كيك",75],["🥤","ميلك شيك",65]] }
  };
  const type = b => TYPES[Object.hasOwn(TYPES, b.type) ? b.type : "broast"];
  const SETTINGS = "local/settings?id=eq.1";
  const EXTRAS = "local/extras";
  const CHEERS = ["تسلم إيديكم 👏", "إنتو جامدين 💪", "مستنيين على نار 🔥", "شكرًا على تعبكم ❤️"];
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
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
  // نماذج العرض بتتحفظ على الجهاز نفسه بس، من غير قاعدة بيانات (الحسابات الحقيقية في pager/tenant.js)
  async function call(query, method = "GET", body, url = BASE) {
    const table = url.split("?")[0].split("/").pop(), store = "akp_demo_" + table;
    let rows = []; try { rows = JSON.parse(localStorage.getItem(store)) || []; } catch (e) {}
    const q = new URLSearchParams(query.replace(/^\?/, "")), id = +String(q.get("id") || url.split("id=eq.")[1] || "").replace("eq.", "");
    if (method === "GET") {
      if (table === "settings") return rows.length ? rows : [{ data: {} }];
      if (table === "extras") { const kind = +q.get("kind").slice(3), day = today();
        return rows.filter(x => x.kind === kind && x.created_at >= day).sort((a, b) => kind === 9 ? b.id - a.id : b.val - a.val || a.id - b.id).slice(0, +q.get("limit")); }
      return rows;
    }
    if (method === "POST") {
      if (table === "orders" && rows.some(x => x.num === body.num && !x.done_at)) throw Object.assign(new Error("db 409"), { status: 409 });
      rows.push({ id: Date.now(), created_at: new Date().toISOString(), ...body });
    } else if (table === "settings") rows = [{ id: 1, ...body }];
    else rows = rows.map(x => x.id === id ? { ...x, ...body } : x);
    localStorage.setItem(store, JSON.stringify(rows.slice(-200)));
    return null;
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
    CHEERS,
    top: g => call(`?select=name,val&kind=eq.${g}&created_at=gte.${today()}&order=val.desc,id.asc&limit=5`, "GET", null, EXTRAS),
    cheers: () => call(`?select=id,val&kind=eq.9&created_at=gte.${today()}&order=id.desc&limit=3`, "GET", null, EXTRAS),
    addScore: (g, name, val) => call("", "POST", { kind: g, name: name.slice(0, 12), val }, EXTRAS),
    cheer: val => call("", "POST", { kind: 9, val }, EXTRAS),
    sync, ICONS, icon, apply, TYPES, type,
    saveBrand: data => call("", "PATCH", { data }, SETTINGS),
    start() { apply(); loadBrand(); setInterval(loadBrand, 60000); sync(); setInterval(sync, 3000); addEventListener("visibilitychange", () => { if (!document.hidden) sync(); }); },
    rate: (id, v) => call(`?id=eq.${id}`, "PATCH", { rating: v }),
    add: n => call("", "POST", { num: n }),
    ready: id => call(`?id=eq.${id}`, "PATCH", { ready_at: new Date().toISOString() }),
    done: id => call(`?id=eq.${id}`, "PATCH", { done_at: new Date().toISOString() })
  };
})();
