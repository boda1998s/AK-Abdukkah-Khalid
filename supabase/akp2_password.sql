-- الأدمن يدّي صاحب مطعم باسورد جديد (مش لحسابات الأدمن)
create or replace function akp2_admin_password(p_id uuid, p_pass text) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not akp2_is_admin() then raise exception 'not_allowed'; end if;
  if length(p_pass) < 8 then raise exception 'short_password'; end if;
  select owner_id into uid from akp2_places where id = p_id and owner_id not in (select user_id from akp2_admins);
  if uid is null then raise exception 'not_allowed'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_pass, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  delete from auth.sessions where user_id = uid;
end $$;
revoke execute on function akp2_admin_password(uuid, text) from public, anon;
grant execute on function akp2_admin_password(uuid, text) to authenticated;
