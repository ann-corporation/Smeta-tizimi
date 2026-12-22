-- Qabul 20270212012600. Faqat tuzilma va huquq tekshiriladi (ma'lumot yozilmaydi). Oxirida ROLLBACK.
-- Kompaniya 17 ga tegilmaydi (onboarding qoidasi): bu fayl hech qanday kompaniya ma'lumotini o'qimaydi ham, yozmaydi ham.
begin;
do $$
declare v_oid oid; f text; d text;
begin
  if to_regclass('public.t2_akt_rekvizit') is null then raise exception 'AKT_REKVIZIT: jadval yo''q'; end if;
  if (select c.relrowsecurity from pg_class c where c.oid = 'public.t2_akt_rekvizit'::regclass) is not true then raise exception 'AKT_REKVIZIT: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_akt_rekvizit', 'select') or has_table_privilege('authenticated', 'public.t2_akt_rekvizit', 'select') then
    raise exception 'AKT_REKVIZIT: jadval anon/authenticated ga ochiq';
  end if;
  foreach f in array array['public.t2_akt_rekvizit_yoz_v1(bigint,bigint,bigint,integer,jsonb,text,uuid)', 'public.t2_akt_rekvizit_ol_v1(bigint,bigint,bigint)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'AKT_REKVIZIT: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'AKT_REKVIZIT: anon/authenticated ochiq %', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'AKT_REKVIZIT: service_role ruxsati yo''q %', f; end if;
  end loop;
  d := pg_get_functiondef('public.t2_akt_rekvizit_yoz_v1(bigint,bigint,bigint,integer,jsonb,text,uuid)'::regprocedure);
  if d !~ 'financial\.write' or d !~ 't2_onboarding_command_log' or d !~ 't2_audit_log' then raise exception 'AKT_REKVIZIT: ruxsat/idempotentlik/audit yo''q'; end if;
  if d ~* '(update|insert\s+into|delete\s+from)\s+(public\.)?t2_akt\s*(\s|\()' then raise exception 'AKT_REKVIZIT: aktning o''ziga yozilmasligi kerak'; end if;
end $$;
rollback;
