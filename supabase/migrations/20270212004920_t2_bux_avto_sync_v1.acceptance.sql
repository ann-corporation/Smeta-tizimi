-- ACCEPTANCE: 20270212004920 (sverka F-3 obyekti + provodka avto-sync navbati + token to'lov xabari). Migratsiya qo'llangandan KEYIN.
-- Faqat kompaniya 123, BITTA tranzaksiya, oxirida ROLLBACK. Og'ir ishchi (butun kompaniya sync) prodda ISHGA TUSHIRILMAYDI (pglite testida isbotlangan).
begin;
set local statement_timeout = '60s';
do $acc$
declare
  v_k bigint := 123; rep text[] := array[]::text[]; v_n integer; v_n2 integer; v_sh bigint; v_ob bigint; v_kalit text; r jsonb; v_oy date := date '2026-01-15';
begin
  if to_regprocedure('public.t2_kesh_bux_sync_fon_ishchi_v1(integer,integer)') is null or to_regprocedure('public._t2_sverka_obyekt_v1(bigint,bigint)') is null
     or to_regprocedure('public.t2_tolov_sorov_xabar_navbat_v1(integer)') is null then raise exception 'AVTO-SYNC: funksiya yo''q (migratsiya qo''llanmagan)'; end if;
  if has_function_privilege('anon', 'public.t2_kesh_bux_sync_fon_ishchi_v1(integer,integer)', 'execute') or has_function_privilege('authenticated', 'public._t2_sverka_obyekt_v1(bigint,bigint)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_tolov_sorov_xabar_navbat_v1(integer)', 'execute') or has_function_privilege('authenticated', 'public.t2_tolov_sorov_xabar_natija_v1(bigint[],boolean)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_tolov_sorov_xabar_navbat_v1(integer)', 'execute') then raise exception 'AVTO-SYNC: ruxsatlar noto''g''ri'; end if;

  -- 1) triggerlar: 3 jadval x 3 amal
  select count(*) into v_n from pg_trigger g where not g.tgisinternal and g.tgname like 't2_bux_sync_navbat_%'
     and g.tgrelid in ('public.t2_forma3'::regclass, 'public.t2_tolov'::regclass, 'public.t2_akt'::regclass);
  rep := rep || (case when v_n = 9 then 'OK   9 ta navbat triggeri (forma3, tolov, akt x insert/update/delete)' else 'FAIL triggerlar soni: ' || v_n end);

  -- 2) sverka obyekti: kompaniya 123 shartnomalari uchun hosila (null - noma'lum, 0 emas)
  select count(*) filter (where public._t2_sverka_obyekt_v1(s.id) is not null), count(*) into v_n, v_n2 from public.t2_shartnoma s where s.kompaniya_id = v_k and s.holat <> 'bekor';
  rep := rep || ('OK   kompaniya 123 shartnomalaridan obyekti aniqlanadigan: ' || v_n || ' / ' || v_n2);
  select f.shartnoma_id into v_sh from public.t2_forma3 f where f.kompaniya_id = v_k and f.manba = 'sotuv' and f.obyekt_id is null and public._t2_sverka_obyekt_v1(f.shartnoma_id) is not null limit 1;
  if v_sh is not null then
    v_ob := public._t2_sverka_obyekt_v1(v_sh);
    rep := rep || (case when exists (select 1 from public.t2_shartnoma_bog b where b.shartnoma_id = v_sh and b.obyekt_id = v_ob and b.holat = 'faol') or v_ob = public._t2_bux_sh_obyekt(v_sh)
                        then 'OK   obyektsiz sotuv F-3 uchun obyekt shartnoma bog''idan olindi (shartnoma ' || v_sh || ' -> obyekt ' || v_ob || ')' else 'FAIL obyekt bog''da yo''q' end);
  else
    rep := rep || 'NOTICE obyekti aniqlanadigan obyektsiz sotuv F-3 topilmadi'::text;
  end if;

  -- 3) navbat: bir kompaniya x oy = BITTA element; takror yozuv yo'q (idempotent)
  if exists (select 1 from public.t2_bux_hisob h where h.kompaniya_id = v_k) then
    v_kalit := format('k=%s|d=%s', v_k, to_char(v_oy, 'YYYY-MM'));
    delete from public.t2_hisob_navbat where tur = 'bux_sync' and kalit = v_kalit;
    perform public._t2_bux_sync_navbatga_v1(jsonb_build_array(jsonb_build_object('k', v_k, 'd', v_oy), jsonb_build_object('k', v_k, 'd', v_oy + 3)));
    perform public._t2_bux_sync_navbatga_v1(jsonb_build_array(jsonb_build_object('k', v_k, 'd', v_oy)));
    select count(*) into v_n from public.t2_hisob_navbat where tur = 'bux_sync' and kalit = v_kalit and so_ralgan is not null;
    rep := rep || (case when v_n = 1 then 'OK   bir kompaniya x oy = 1 navbat elementi (takror qo''yish yangi qator ochmadi)' else 'FAIL navbat elementlari: ' || v_n end);
  else
    rep := rep || 'NOTICE kompaniya 123 da buxgalteriya boshlanmagan - navbat tekshiruvi o''tkazib yuborildi'::text;
  end if;

  -- 4) token xabari navbati: tuzilma (xabar yuborilmaydi; rollback)
  r := public.t2_tolov_sorov_xabar_navbat_v1(1);
  rep := rep || (case when r ->> 'ok' = 'true' and jsonb_typeof(r -> 'sorovlar') = 'array' and jsonb_typeof(r -> 'superadminlar') = 'array'
                      then 'OK   token xabar navbati: sorovlar=' || jsonb_array_length(r -> 'sorovlar') || ', superadminlar=' || jsonb_array_length(r -> 'superadminlar') else 'FAIL xabar navbati: ' || left(r::text, 200) end);

  raise notice E'\n%', array_to_string(rep, E'\n');
  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then raise exception 'ACCEPTANCE FAIL'; end if;
end $acc$;
rollback;
