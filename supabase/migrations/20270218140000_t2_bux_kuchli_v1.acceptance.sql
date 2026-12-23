-- ACCEPTANCE 20270218140000_t2_bux_kuchli_v1 (yengil: faqat katalog; biznes qatori o'qilmaydi va yozilmaydi, sintetik qator yaratilmaydi; ROLLBACK).
-- Raqamlar va yozuv yo'li isboti: supabase/tests/bux-kuchli-pglite.mjs (disposable DB only; never prod).
begin;
set transaction read only;

do $acc$
declare r record;
begin
  for r in select f.nom::regprocedure as f, f.tur, f.ochiq from (values
      ('public._t2_sklad_kochirish_ruxsat(bigint,bigint,boolean)', 's', false), ('public._t2_sklad_obyekt_zaxira_v1(bigint)', 's', false),
      ('public._t2_bux_provodkasiz_v1(bigint)', 's', false), ('public._t2_bux_kuchli_versiya_v1(bigint)', 's', false),
      ('public.t2_sklad_kochirish_yoz_v1(bigint,bigint,bigint,bigint,date,jsonb,text,uuid)', 'v', true), ('public.t2_sklad_kochirish_bekor_v1(bigint,bigint,bigint,text)', 'v', true),
      ('public.t2_sklad_kochirish_royxat_v1(bigint,bigint,integer)', 's', true), ('public.t2_pul_uch_foyda_v1(bigint,bigint)', 'v', true),
      ('public.t2_kesh_pul_uch_foyda_v1(bigint,bigint)', 'v', true), ('public.t2_bux_davr_tekshir_v1(bigint,bigint,date)', 'v', true),
      ('public.t2_kesh_pul_davr_tekshir_v1(bigint,bigint,date)', 'v', true)) f(nom, tur, ochiq) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char"
                     and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then
      raise exception 'ACC 1: % definer/volatile/search_path', r.f; end if;
    if r.ochiq and not has_function_privilege('service_role', r.f::oid, 'execute') then raise exception 'ACC 2: % service_role grant yo''q', r.f; end if;
    if has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then raise exception 'ACC 3: % ochiq', r.f; end if;
  end loop;
  -- Ruxsat keshdan oldin tekshiriladi
  for r in select p.proname, p.prosrc from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_kesh_pul_uch_foyda_v1', 't2_kesh_pul_davr_tekshir_v1') loop
    if position('_t2_bux_ruxsat' in r.prosrc) = 0 or position('_t2_bux_ruxsat' in r.prosrc) > position('_t2_kesh_ol' in r.prosrc) then raise exception 'ACC 4: % ruxsat keshdan keyin', r.proname; end if;
  end loop;
  -- Ko'chirish ombor harakati jurnaliga yozmaydi: xarajat va foyda o'zgarmaydi (egasi qarorigacha)
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_sklad_kochirish_yoz_v1', 't2_sklad_kochirish_bekor_v1')
               and p.prosrc ~* '(insert\s+into|update|delete\s+from)\s+public\.(t2_sklad_harakat|t2_bux_provodka|t2_xarajat)') then
    raise exception 'ACC 5: ko''chirish xarajat manbasiga yozyapti'; end if;
  for r in select c.relname, c.relrowsecurity, c.oid from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('t2_sklad_kochirish', 't2_sklad_kochirish_harakat') loop
    if not r.relrowsecurity or has_table_privilege('anon', r.oid, 'select') or has_table_privilege('authenticated', r.oid, 'select') then raise exception 'ACC 6: % himoyasiz', r.relname; end if;
    if not exists (select 1 from pg_trigger t where t.tgrelid = r.oid and t.tgname = r.relname || '_qotir' and t.tgenabled = 'O') then raise exception 'ACC 7: % qotirilmagan', r.relname; end if;
  end loop;
end $acc$;

rollback;
