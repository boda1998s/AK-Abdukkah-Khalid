// ألعاب الانتظار. كل لعبة: start(box, {type, set, over, beep}) وترجع دالة توقفها.
const AKGAMES = (() => {
  const el = (tag, box, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; box.append(e); return e; };
  const brandColor = () => getComputedStyle(document.documentElement).getPropertyValue("--brand").trim() || "#EC1924";
  const canvas = (box) => { const c = el("canvas", box), w = box.clientWidth, h = box.clientHeight, r = devicePixelRatio || 1; c.width = w * r; c.height = h * r; const g = c.getContext("2d"); g.scale(r, r); return { c, g, w, h }; };

  function hunt(box, a) {
    let score = 0, left = 30;
    const t = el("button", box, "prey"); t.textContent = a.type.game; t.setAttribute("aria-label", a.type.title);
    const hop = () => { t.style.right = Math.random() * 80 + "%"; t.style.top = Math.random() * 75 + "%"; };
    t.onpointerdown = () => { a.set(++score); a.beep(1400 + score * 20); hop(); };
    hop(); a.set(0, "⏱ " + left);
    const h = setInterval(hop, 900), c = setInterval(() => { a.set(score, "⏱ " + --left); if (!left) a.over(score); }, 1000);
    return () => { clearInterval(h); clearInterval(c); };
  }

  function memory(box, a) {
    const pics = [...new Set([...a.type.menu.map(m => m[0]), "🍩", "🍋", "🍓", "🥨"])].slice(0, 6);
    const deck = [...pics, ...pics].map(p => [Math.random(), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    const grid = el("div", box, "cards"); let open = [], found = 0, moves = 0, wait;
    a.set(0, "محاولات: 0");
    deck.forEach(p => { const b = el("button", grid); b.textContent = "؟"; b.setAttribute("aria-label", "كارت");
      b.onclick = () => { if (open.length === 2 || b.textContent !== "؟") return; b.textContent = p; b.className = "up"; open.push(b); if (open.length < 2) return;
        a.set(found, "محاولات: " + ++moves);
        if (open[0].textContent === open[1].textContent) { open = []; a.set(++found, "محاولات: " + moves); a.beep(1500); if (found === 6) wait = setTimeout(() => a.over(Math.max(10, 100 - (moves - 6) * 6)), 500); }
        else wait = setTimeout(() => { open.forEach(x => { x.textContent = "؟"; x.className = ""; }); open = []; }, 700); }; });
    return () => clearTimeout(wait);
  }

  function tower(box, a) {
    const { c, g, w, h } = canvas(box), H = 24, color = brandColor();
    let stack = [{ x: w * .25, w: w * .5 }], cur = { x: 0, w: w * .5 }, dir = 1, id, last;
    a.set(0, "دوس علشان تنزّل");
    const draw = now => { const dt = Math.min(40, now - (last ?? now)); last = now;
      cur.x += dir * dt * (.16 + stack.length * .008); if (cur.x <= 0) dir = 1; if (cur.x + cur.w >= w) dir = -1;
      g.clearRect(0, 0, w, h); const off = Math.max(0, (stack.length + 2) * H - h);
      [...stack, cur].forEach((b, i) => { g.fillStyle = i % 2 ? color : "#231c22"; g.fillRect(b.x, h - (i + 1) * H + off, b.w, H - 2); });
      id = requestAnimationFrame(draw); };
    c.onpointerdown = () => { const top = stack[stack.length - 1], x = Math.max(cur.x, top.x), width = Math.min(cur.x + cur.w, top.x + top.w) - x;
      if (width <= 2) return a.over(stack.length - 1);
      stack.push({ x, w: width }); cur = { x: 0, w: width }; dir = 1; a.set(stack.length - 1); a.beep(700 + stack.length * 40); };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }

  function catcher(box, a) {
    const { c, g, w, h } = canvas(box), good = [...new Set(a.type.menu.map(m => m[0]))];
    let x = w / 2, items = [], score = 0, t = 0, next = 0, id, last;
    a.set(0, "اهرب من 💣");
    const move = e => x = Math.max(22, Math.min(w - 22, e.clientX - c.getBoundingClientRect().left));
    c.onpointerdown = c.onpointermove = move;
    const draw = now => { const dt = Math.min(40, now - (last ?? now)); last = now; t += dt;
      if (t > next) { next = t + Math.max(350, 750 - t / 80); items.push({ x: 20 + Math.random() * (w - 40), y: -20, p: Math.random() < .25 ? "💣" : good[Math.floor(Math.random() * good.length)] }); }
      g.clearRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "28px system-ui"; g.fillStyle = "#000";
      for (const i of items) { i.y += dt * (.13 + t / 400000); g.fillText(i.p, i.x, i.y);
        if (!i.gone && Math.abs(i.y - (h - 28)) < 18 && Math.abs(i.x - x) < 34) { if (i.p === "💣") return a.over(score); i.gone = true; a.set(++score); a.beep(1300); } }
      items = items.filter(i => !i.gone && i.y < h + 20);
      g.font = "40px system-ui"; g.fillText("🧺", x, h - 24);
      id = requestAnimationFrame(draw); };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }

  function rows(box, a) {
    const W = 8, Ht = 11, keys = el("div", box, "keys2"), view = el("div", box, "view");
    const { g, w, h } = canvas(view), s = Math.floor(Math.min(w / W, h / Ht)), ox = (w - s * W) / 2, color = brandColor();
    const SHAPES = [[[1,1,1,1]], [[1,1],[1,1]], [[1,1,1],[0,1,0]], [[1,1,1],[1,0,0]], [[1,1,1],[0,0,1]], [[1,1,0],[0,1,1]], [[0,1,1],[1,1,0]]];
    const grid = Array.from({ length: Ht }, () => Array(W).fill(0));
    let p, score = 0, timer, dead = false;
    const fits = (m, x, y) => m.every((r, j) => r.every((v, i) => !v || (x + i >= 0 && x + i < W && y + j < Ht && !grid[y + j][x + i])));
    const draw = () => { g.clearRect(0, 0, w, h); g.fillStyle = "#fff"; g.fillRect(ox, 0, s * W, s * Ht);
      const cell = (i, j, c) => { g.fillStyle = c; g.fillRect(ox + i * s + 1, j * s + 1, s - 2, s - 2); };
      grid.forEach((r, j) => r.forEach((v, i) => v && cell(i, j, "#231c22")));
      p.m.forEach((r, j) => r.forEach((v, i) => v && cell(p.x + i, p.y + j, color))); };
    const spawn = () => { const m = SHAPES[Math.floor(Math.random() * SHAPES.length)]; p = { m, x: Math.floor((W - m[0].length) / 2), y: 0 }; if (!fits(m, p.x, 0)) { dead = true; a.over(score); } };
    const down = () => { if (dead) return; if (fits(p.m, p.x, p.y + 1)) p.y++; else {
        p.m.forEach((r, j) => r.forEach((v, i) => { if (v) grid[p.y + j][p.x + i] = 1; }));
        for (let j = Ht - 1; j >= 0; j--) if (grid[j].every(Boolean)) { grid.splice(j, 1); grid.unshift(Array(W).fill(0)); j++; score += 10; a.beep(1600); }
        a.set(score); spawn(); }
      if (!dead) draw(); };
    const act = [["▶", "يمين", () => fits(p.m, p.x + 1, p.y) && p.x++], ["⟳", "لف", () => { const m = p.m[0].map((_, i) => p.m.map(r => r[i]).reverse()); if (fits(m, p.x, p.y)) p.m = m; }], ["▼", "نزّل", down], ["◀", "شمال", () => fits(p.m, p.x - 1, p.y) && p.x--]];
    act.forEach(([txt, label, fn]) => { const b = el("button", keys); b.textContent = txt; b.dir = "ltr"; b.setAttribute("aria-label", label); b.onclick = () => { if (dead) return; fn(); if (!dead) draw(); }; });
    a.set(0, "املا الصف"); spawn(); draw(); timer = setInterval(down, 650);
    return () => { dead = true; clearInterval(timer); };
  }

  return [
    { icon: "🎯", name: "صيد", play: hunt },
    { icon: "🧠", name: "الذاكرة", hint: "اقلب الكروت ولاقي كل اتنين شبه بعض", play: memory },
    { icon: "🏗️", name: "البرج", hint: "دوس علشان تنزّل الدور فوق اللي قبله", play: tower },
    { icon: "🧺", name: "اللقّاط", hint: "حرّك السلة بصباعك، واهرب من القنابل", play: catcher },
    { icon: "🧱", name: "رُصّ", hint: "رص القطع واملا الصف علشان يختفي", play: rows }
  ];
})();
