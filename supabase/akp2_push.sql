-- إشعارات «طلبك جاهز» المتكررة. الجداول مقفولة.
alter table akp2_orders add column if not exists acked_at timestamptz, add column if not exists push_at timestamptz;
create table if not exists akp2_push (order_id bigint not null references akp2_orders on delete cascade,
  endpoint text not null, sub jsonb not null, url text not null, primary key (order_id, endpoint));
create table if not exists akp2_vapid (id int primary key default 1 check (id = 1), public_key text not null, private_key text not null);
alter table akp2_push enable row level security; alter table akp2_vapid enable row level security;
revoke all on akp2_push, akp2_vapid from anon, authenticated;
grant select, insert, update, delete on akp2_push, akp2_vapid, akp2_orders to service_role;

create or replace function akp2_push_key() returns text language sql stable security definer set search_path = public as
$$ select public_key from akp2_vapid where id = 1 $$;
create or replace function akp2_subscribe(p_code text, p_id bigint, p_sub jsonb, p_url text) returns void language plpgsql security definer set search_path = public as $$
begin
  -- بنقبل عناوين خدمات الإشعارات المعروفة بس
  if coalesce(p_sub->>'endpoint','') !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
    or length(p_sub::text) > 2000 or length(p_url) > 300 then raise exception 'not_allowed'; end if;
  insert into akp2_push (order_id, endpoint, sub, url)
    select o.id, p_sub->>'endpoint', p_sub, p_url from akp2_orders o join akp2_places p on p.id = o.place_id
    where o.id = p_id and p.code = p_code and o.done_at is null and akp2_active(p)
      and (select count(*) from akp2_push x where x.order_id = o.id) < 5
    on conflict (order_id, endpoint) do update set sub = excluded.sub, url = excluded.url;
end $$;
create or replace function akp2_ack(p_code text, p_id bigint) returns void language sql security definer set search_path = public as $$
  update akp2_orders o set acked_at = now() from akp2_places p where o.id = p_id and o.place_id = p.id and p.code = p_code and o.ready_at is not null $$;
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in ('akp2_push_key','akp2_subscribe','akp2_ack') loop
    execute format('revoke execute on function %s from public', f); execute format('grant execute on function %s to anon, authenticated', f); end loop;
end $$;
