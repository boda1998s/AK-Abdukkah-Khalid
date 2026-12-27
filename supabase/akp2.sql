-- AK PAGER: حساب لكل مطعم. كل الجداول مقفولة، والدخول من الدوال دي بس.
create table if not exists akp2_admins (user_id uuid primary key references auth.users on delete cascade);
create table if not exists akp2_places (
  id uuid primary key default gen_random_uuid(),
  code text unique not null default substr(replace(gen_random_uuid()::text,'-',''),1,8),
  join_key text not null default substr(replace(gen_random_uuid()::text,'-',''),1,10),
  owner_id uuid unique not null references auth.users on delete cascade,
  name text not null, city text not null default '', plan int not null default 1 check (plan between 0 and 2),
  settings jsonb not null default '{}', trial_ends timestamptz not null default now() + interval '7 days',
  paid_until date, blocked boolean not null default false, created_at timestamptz not null default now());
create table if not exists akp2_staff (user_id uuid primary key references auth.users on delete cascade,
  place_id uuid not null references akp2_places on delete cascade);
create table if not exists akp2_orders (id bigint generated always as identity primary key,
  place_id uuid not null references akp2_places on delete cascade, num int not null check (num between 1 and 99999),
  created_at timestamptz not null default now(), ready_at timestamptz, done_at timestamptz, rating int check (rating between 0 and 2));
create unique index if not exists akp2_open on akp2_orders (place_id, num) where done_at is null;
create table if not exists akp2_extras (id bigint generated always as identity primary key,
  place_id uuid not null references akp2_places on delete cascade, kind int not null check (kind between 0 and 9),
  name text check (length(name) <= 12), val int not null check (val between 0 and 1000), created_at timestamptz not null default now());
alter table akp2_admins enable row level security; alter table akp2_places enable row level security;
alter table akp2_staff enable row level security; alter table akp2_orders enable row level security;
alter table akp2_extras enable row level security;
revoke all on akp2_admins, akp2_places, akp2_staff, akp2_orders, akp2_extras from anon, authenticated;

create or replace function akp2_is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from akp2_admins where user_id = auth.uid()) $$;
create or replace function akp2_mine() returns uuid language sql stable security definer set search_path = public as
$$ select coalesce((select id from akp2_places where owner_id = auth.uid()), (select place_id from akp2_staff where user_id = auth.uid())) $$;
create or replace function akp2_active(p akp2_places) returns boolean language sql stable as
$$ select not p.blocked and (p.trial_ends > now() or coalesce(p.paid_until >= current_date, false)) $$;
create or replace function akp2_info(p akp2_places, full_info boolean) returns jsonb language sql stable set search_path = public as
$$ select jsonb_build_object('id', p.id, 'code', p.code, 'name', p.name, 'city', p.city, 'plan', p.plan, 'settings', p.settings,
  'trial_ends', p.trial_ends, 'paid_until', p.paid_until, 'blocked', p.blocked, 'active', akp2_active(p))
  || case when full_info then jsonb_build_object('join_key', p.join_key) else '{}'::jsonb end $$;

create or replace function akp2_me() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p akp2_places;
begin
  if akp2_is_admin() then return jsonb_build_object('role','admin'); end if;
  select * into p from akp2_places where id = akp2_mine();
  if p.id is null then return jsonb_build_object('role','none'); end if;
  return jsonb_build_object('role', case when p.owner_id = auth.uid() then 'owner' else 'cashier' end, 'place', akp2_info(p, p.owner_id = auth.uid()));
end $$;
create or replace function akp2_create_place(p_name text, p_city text, p_plan int) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or akp2_mine() is not null or akp2_is_admin() then raise exception 'not_allowed'; end if;
  if length(trim(p_name)) not between 2 and 40 then raise exception 'bad_name'; end if;
  insert into akp2_places (owner_id, name, city, plan) values (auth.uid(), trim(p_name), left(coalesce(p_city,''),40), p_plan);
  return akp2_me();
end $$;
create or replace function akp2_join(p_key text) returns jsonb language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select id into pid from akp2_places where join_key = p_key;
  if auth.uid() is null or pid is null or akp2_mine() is not null or akp2_is_admin() then raise exception 'not_allowed'; end if;
  insert into akp2_staff values (auth.uid(), pid);
  return akp2_me();
end $$;
create or replace function akp2_save(p_settings jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if length(p_settings::text) > 300000 then raise exception 'too_big'; end if;
  update akp2_places set settings = p_settings, name = coalesce(nullif(left(trim(p_settings->>'name'),40),''), name) where owner_id = auth.uid();
  if not found then raise exception 'not_allowed'; end if;
end $$;
create or replace function akp2_live() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if akp2_mine() is null then raise exception 'not_allowed'; end if;
  return coalesce((select jsonb_agg(to_jsonb(o) - 'place_id' order by o.created_at) from akp2_orders o
    where o.place_id = akp2_mine() and (o.done_at is null or o.created_at > now() - interval '24 hours')), '[]');
end $$;
create or replace function akp2_add(p_num int) returns void language plpgsql security definer set search_path = public as $$
declare p akp2_places;
begin
  select * into p from akp2_places where id = akp2_mine();
  if p.id is null then raise exception 'not_allowed'; end if;
  if not akp2_active(p) then raise exception 'expired'; end if;
  insert into akp2_orders (place_id, num) values (p.id, p_num);
exception when unique_violation then raise exception 'duplicate';
end $$;
create or replace function akp2_mark(p_id bigint, p_what text) returns void language plpgsql security definer set search_path = public as $$
begin
  update akp2_orders set ready_at = case when p_what = 'ready' then now() else ready_at end,
    done_at = case when p_what = 'done' then now() else done_at end where id = p_id and place_id = akp2_mine();
  if not found then raise exception 'not_allowed'; end if;
end $$;
create or replace function akp2_admin_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not akp2_is_admin() then raise exception 'not_allowed'; end if;
  return coalesce((select jsonb_agg(akp2_info(p, false) || jsonb_build_object('orders',
    (select count(*) from akp2_orders o where o.place_id = p.id and o.created_at > date_trunc('month', now()))) order by p.created_at desc) from akp2_places p), '[]');
end $$;
create or replace function akp2_admin_set(p_id uuid, p_plan int, p_months int, p_blocked boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not akp2_is_admin() then raise exception 'not_allowed'; end if;
  update akp2_places set plan = coalesce(p_plan, plan), blocked = coalesce(p_blocked, blocked),
    paid_until = case when p_months > 0 then (greatest(coalesce(paid_until, current_date), current_date) + make_interval(months => p_months))::date else paid_until end
    where id = p_id;
end $$;
-- للزبون وشاشة العرض (من غير دخول، بكود المكان)
create or replace function akp2_public(p_code text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', p.name, 'settings', p.settings, 'active', akp2_active(p), 'orders',
    coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'num',o.num,'created_at',o.created_at,'ready_at',o.ready_at) order by o.created_at)
      from akp2_orders o where o.place_id = p.id and o.done_at is null), '[]'))
  from akp2_places p where p.code = p_code $$;
create or replace function akp2_rate(p_code text, p_id bigint, p_v int) returns void language sql security definer set search_path = public as $$
  update akp2_orders o set rating = p_v from akp2_places p where o.id = p_id and o.place_id = p.id and p.code = p_code and o.rating is null $$;
create or replace function akp2_extra_add(p_code text, p_kind int, p_name text, p_val int) returns void language sql security definer set search_path = public as $$
  insert into akp2_extras (place_id, kind, name, val) select id, p_kind, left(p_name,12), p_val from akp2_places p where code = p_code and akp2_active(p)
    and (select count(*) from akp2_extras e where e.place_id = p.id and e.created_at > now() - interval '1 day') < 500 $$;
create or replace function akp2_extras_list(p_code text, p_kind int) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]') from (select e.id, e.name, e.val from akp2_extras e join akp2_places p on p.id = e.place_id
    where p.code = p_code and e.kind = p_kind and e.created_at > date_trunc('day', now())
    order by case when p_kind = 9 then e.id end desc, e.val desc, e.id limit 5) x $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname like 'akp2\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f); end loop;
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('akp2_public','akp2_rate','akp2_extra_add','akp2_extras_list') loop execute format('grant execute on function %s to anon, authenticated', f); end loop;
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('akp2_me','akp2_create_place','akp2_join','akp2_save','akp2_live','akp2_add','akp2_mark','akp2_admin_list','akp2_admin_set') loop
    execute format('grant execute on function %s to authenticated', f); end loop;
end $$;
