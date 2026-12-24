-- ACCEPTANCE 20270220120000_t2_bitta_akkaunt_v1 (yengil: faqat katalog va sozlama; akkaunt qatori o'qilmaydi va yozilmaydi; ROLLBACK).
-- Xatti-harakat isboti: supabase/tests/bitta-akkaunt-pglite.mjs (disposable DB only; never prod).
begin;
set transaction read only;

do $acc$
declare r record; t text;
begin
  foreach t in array array['t2_akkaunt_sozlama', 't2_akkaunt_telefon_izi', 't2_akkaunt_qurilma_izi', 't2_akkaunt_signal', 't2_akkaunt_juftlik', 't2_akkaunt_birlashtirish', 't2_akkaunt_birlashtirish_jurnal'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'ACC 1: % RLS o''chiq', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then raise exception 'ACC 2: % ochiq', t; end if;
  end loop;
  for r in select f.nom::regprocedure as f, f.tur, f.ochiq from (values
      ('public.t2_akkaunt_shubha_royxat_v1(bigint,integer)', 's', true), ('public.t2_akkaunt_boshqa_odam_v1(bigint,bigint,bigint,text,uuid)', 'v', true),
      ('public.t2_akkaunt_birlashtir_v1(bigint,bigint,bigint,text,boolean,uuid)', 'v', true), ('public.t2_akkaunt_birlashtir_qaytar_v1(bigint,bigint,text,uuid)', 'v', true),
      ('public.t2_hisob_birlashtir_v1(bigint,text,text)', 'v', true), ('public.t2_hisob_birlashtir_v2(bigint,bigint,text,uuid)', 'v', true), ('public._t2_akkaunt_birlashtir_yadro_v1(bigint,bigint,bigint,text,boolean,uuid)', 'v', false),
      ('public.t2_asosiy_akkaunt_v1(bigint)', 's', true), ('public._t2_asosiy_akkauntmi_v1(bigint)', 's', true),
      ('public.t2_telefon_gateway_boshla_v1(bigint,text,text,uuid)', 'v', true), ('public.t2_telefon_gateway_tasdiqla_v1(bigint,bigint)', 'v', true), ('public.t2_telefon_telegram_tasdiqla_v1(bigint,text,text)', 'v', true),
      ('public._t2_akkaunt_belgilar_v1()', 's', false), ('public._t2_akkaunt_xulosa_v1(bigint)', 's', false), 
      ('public._t2_token_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_sklad_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_yb_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_bz_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_tomon_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_kadr_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_loyiha_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_nazorat_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_hm_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_sotuv_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_platforma_akkaunt_kochir_v1(bigint,bigint,boolean)', 'v', false),
      ('public._t2_yb_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_bz_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_tomon_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_kadr_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_loyiha_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_nazorat_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_hm_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_sotuv_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_platforma_akkaunt_qaytar_v1(bigint,bigint,jsonb)', 'v', false),
      ('public._t2_akkaunt_xesh_v1(text,text)', 's', false), ('public._t2_telefon_band_v1(text,bigint)', 's', false)) f(nom, tur, ochiq) loop
    if not exists (select 1 from pg_proc p where p.oid = r.f::oid and p.prosecdef and p.provolatile = r.tur::"char"
                     and position('search_path=public, pg_temp' in coalesce(array_to_string(p.proconfig, ','), '')) > 0) then raise exception 'ACC 3: % definer/volatile/search_path', r.f; end if;
    if has_function_privilege('service_role', r.f::oid, 'execute') is distinct from r.ochiq then raise exception 'ACC 4: % service_role grant', r.f; end if;
    if has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then raise exception 'ACC 5: % ochiq', r.f; end if;
  end loop;
  for r in select p.proname, p.prosrc from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('t2_akkaunt_shubha_royxat_v1', 't2_akkaunt_boshqa_odam_v1', 't2_akkaunt_birlashtir_v1', 't2_akkaunt_birlashtir_qaytar_v1') loop
    if position('t2_platforma_superadmin(p_actor_id)' in r.prosrc) = 0 then raise exception 'ACC 6: % superadmin tekshiruvi yo''q', r.proname; end if;
  end loop;
  -- Birlashtirish yadrosi dinamik SQL siz: domen himoyasi ko'rmaydigan yozish yo'li bo'lmasin.
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like '%\_akkaunt\_kochir\_v1' or p.proname like '%\_akkaunt\_qaytar\_v1' or p.proname like '%t2\_akkaunt\_birlashtir%' or p.proname like 't2\_hisob\_birlashtir%')
      and p.prosrc ~* '\mexecute\M') then raise exception 'ACC 11: birlashtirishda dinamik SQL bor'; end if;
  -- Chetlab o'tish yo'li yo'q: birlashtiradigan uch kirishning hammasi bitta yadrodan o'tadi.
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and position('public._t2_akkaunt_birlashtir_yadro_v1(' in p.prosrc) > 0 and p.proname in ('t2_akkaunt_birlashtir_v1', 't2_hisob_birlashtir_v1', 't2_hisob_birlashtir_v2')) <> 3
    or exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc ~ 'holat = ''birlashtirildi'', birlashgan_id' and p.proname <> '_t2_platforma_akkaunt_kochir_v1') then raise exception 'ACC 12: birlashtirishning chetlab o''tish yo''li bor'; end if;
  if position('TELEFON_BAND' in (select prosrc from pg_proc where oid = 'public.t2_telefon_gateway_boshla_v1(bigint,text,text,uuid)'::regprocedure)) > 0 then raise exception 'ACC 7: raqam bandligi isbotdan oldin aytilyapti'; end if;
  if not exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 't2_foydalanuvchi_telefon_e164_uq') then raise exception 'ACC 8: telefon yagonaligi indeksi yo''q'; end if;
  -- Bosqichlilik: telefon majburiyligi sukutda O'CHIQ (egasi qaroridan keyin alohida yoqiladi).
  if not exists (select 1 from public.t2_akkaunt_sozlama where id = 1 and length(tuz) = 64) then raise exception 'ACC 9: sozlama'; end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgname in ('t2_akkaunt_telefon_izi', 't2_akkaunt_qurilma_izi')) <> 2 then raise exception 'ACC 10: belgi triggerlari'; end if;
end $acc$;

rollback;
