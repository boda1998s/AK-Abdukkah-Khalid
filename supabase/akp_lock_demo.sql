-- قفل جداول النموذج القديم: محدش من برّه يقرا ولا يكتب (البيانات نفسها ما بتتمسحش)
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('akp_orders','akp_settings','akp_extras') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop;
end $$;
revoke all on akp_orders, akp_settings, akp_extras from anon, authenticated;
