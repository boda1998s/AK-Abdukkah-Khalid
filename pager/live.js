// مزامنة لحظية بين شاشة الكاشير وموبايل الزبون (Supabase Realtime broadcast، من غير ما يتخزن حاجة)
function AKLive(room, on, ready) {
  const URL_ = "wss://rctcyqolelkovfvrzaqf.supabase.co/realtime/v1/websocket?vsn=1.0.0&apikey=sb_publishable_0XwRjDwnF-CyDaSHidlSsg_Mv27TW1e";
  const topic = "realtime:pager-demo-" + room; let ws, joined = false, ref = 0, beat;
  const raw = (event, payload, t) => ws.readyState === 1 && ws.send(JSON.stringify({ topic: t || topic, event, payload, ref: String(++ref) }));
  (function open() {
    try { ws = new WebSocket(URL_); } catch (e) { return; }
    ws.onopen = () => { raw("phx_join", { config: { broadcast: { self: false } } }); beat = setInterval(() => raw("heartbeat", {}, "phoenix"), 25000); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m.topic !== topic) return;
      if (m.event === "phx_reply" && !joined && m.payload.status === "ok") { joined = true; ready && ready(); }
      else if (m.event === "broadcast") on(m.payload.payload); };
    ws.onclose = () => { clearInterval(beat); joined = false; setTimeout(open, 2000); };
  })();
  return { send: p => joined && raw("broadcast", { type: "broadcast", event: "m", payload: p }) };
}
