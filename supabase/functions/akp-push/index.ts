// بيبعت إشعار «طلبك جاهز» كل 5 ثواني لمدة دقيقتين، أو لحد ما الزبون يرد.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const SITE = "https://ak-pager.abdullah-is-king.workers.dev";
const ORIGINS = [SITE, "https://boda1998s.github.io"];
const CORS = { "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// المفاتيح بتتولد هنا مرة واحدة وبتتحفظ في جدول مقفول
async function keys() {
  const read = async () => (await db.from("akp2_vapid").select("public_key,private_key").eq("id", 1).maybeSingle()).data;
  let k = await read();
  if (!k) {
    const n = webpush.generateVAPIDKeys();
    await db.from("akp2_vapid").insert({ id: 1, public_key: n.publicKey, private_key: n.privateKey });
    k = await read();
  }
  return k!;
}

async function ring(id: number, k: { public_key: string; private_key: string }) {
  webpush.setVapidDetails(SITE + "/pager/", k.public_key, k.private_key);
  const end = Date.now() + 115000;
  while (Date.now() < end) {
    const { data: o } = await db.from("akp2_orders").select("num,acked_at,done_at").eq("id", id).maybeSingle();
    if (!o || o.acked_at || o.done_at) return;
    const { data: subs } = await db.from("akp2_push").select("endpoint,sub,url").eq("order_id", id);
    await Promise.all((subs || []).map((s) =>
      webpush.sendNotification(s.sub, JSON.stringify({ num: o.num, id, url: s.url }), { TTL: 60, urgency: "high" })
        .catch(async (e: { statusCode?: number }) => { if (e.statusCode === 404 || e.statusCode === 410) await db.from("akp2_push").delete().eq("endpoint", s.endpoint); })));
    await new Promise((r) => setTimeout(r, 5000));
  }
}

async function handle(req: Request) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  // لازم يكون كاشير أو صاحب مطعم داخل بحسابه، والطلب من مطعمه
  const me = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: orders, error } = await me.rpc("akp2_live");
  if (error) return reply({ error: "not_allowed" }, 401);
  const k = await keys();
  const { order_id } = await req.json().catch(() => ({}));
  if (!order_id) return reply({ ok: true });
  const order = (orders as { id: number; ready_at: string | null }[]).find((o) => o.id === order_id);
  if (!order?.ready_at) return reply({ error: "not_ready" }, 400);
  // مرة واحدة بس لكل طلب
  const { data: first } = await db.from("akp2_orders").update({ push_at: new Date().toISOString() }).eq("id", order_id).is("push_at", null).select("id");
  if (first?.length) (globalThis as any).EdgeRuntime.waitUntil(ring(order_id, k));
  return reply({ ok: true });
}

// المواقع المسموح لها تنادي الوظيفة
Deno.serve(async (req) => {
  const res = await handle(req), origin = req.headers.get("Origin") || "";
  if (ORIGINS.includes(origin)) res.headers.set("Access-Control-Allow-Origin", origin);
  return res;
});
