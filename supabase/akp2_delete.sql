-- مسح مطعم نهائي: بياناته وحسابات صاحبه والكاشير (ما عدا حساب الأدمن)
create or replace function akp2_admin_delete(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare victims uuid[];
begin
  if not akp2_is_admin() then raise exception 'not_allowed'; end if;
  select array_agg(u) into victims from (select owner_id u from akp2_places where id = p_id union select user_id from akp2_staff where place_id = p_id) x
    where u not in (select user_id from akp2_admins);
  delete from akp2_places where id = p_id;
  delete from auth.users where id = any(coalesce(victims, '{}'));
end $$;
revoke execute on function akp2_admin_delete(uuid) from public, anon;
grant execute on function akp2_admin_delete(uuid) to authenticated;
