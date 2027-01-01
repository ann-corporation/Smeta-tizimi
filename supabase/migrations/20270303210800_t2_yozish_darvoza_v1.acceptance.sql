-- Qabul 20270303210800_t2_yozish_darvoza_v1 (BEGIN..ROLLBACK; iz qolmaydi).
begin;
do $t$ declare x text; f record; begin
  foreach x in array array['t2_shartnoma_oylik_paket_saqla_v1','t2_shartnoma_hujjat_bogla_v1','t2_shartnoma_hujjat_ajrat_v1','t2_aosr_yoz_v3','t2_shartnoma_saqla_v3',
      't2_sklad_markaziy_prixod_import_v1','t2_sklad_markaziy_prixod_storno_v1','t2_sklad_markaziy_berdim_v1',
      't2_ombor_kirish_v1','t2_haqiqiy_narx_yoz_v1','t2_narx_nom_juft_yoz_v1','_t2_sklad_kochirish_ruxsat','t2_sklad_kirish_nazorat_yoz_v1','t2_sklad_kirish_nazorat_yop_v1'] loop
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x and position('_t2_yozuv_soha_' in pg_get_functiondef(p.oid)) > 0) <> 1 then
      raise exception 'ACCEPT_FAIL: % soha ruxsatini so''ramaydi', x; end if;
  end loop;
  -- Geodezistning o'z ishi yopilmagan.
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_aosr_ijro_sxema_yoz_v1','t2_aosr_ijro_geodez_yoz_v1','t2_aosr_ijro_bekor_v1')
               and position('_t2_yozuv_soha_' in pg_get_functiondef(p.oid)) > 0) then raise exception 'ACCEPT_FAIL: ijro hujjati yopilgan'; end if;
  if position('_t2_azo_daraja_yetadi_v1' in pg_get_functiondef('public.t2_membership_command_v3(bigint,bigint,bigint,text,jsonb,uuid)'::regprocedure)) = 0
     or position('_t2_kirish_taklif_rol_yaroqli_v1' in pg_get_functiondef('public.t2_membership_command_v3(bigint,bigint,bigint,text,jsonb,uuid)'::regprocedure)) = 0 then
    raise exception 'ACCEPT_FAIL: a''zolik buyrug''i'; end if;
  if position('fakt.write' in pg_get_functiondef('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)'::regprocedure)) = 0 then raise exception 'ACCEPT_FAIL: navbat'; end if;
  if position('f2.prepare' in pg_get_functiondef('public._t2_f2_tekshiruv_rol_v1(bigint,bigint)'::regprocedure)) = 0 then raise exception 'ACCEPT_FAIL: F-2 tekshiruv roli'; end if;
  for f in select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('_t2_yozuv_soha_v1','_t2_yozuv_soha_talab_v1','_t2_azo_daraja_yetadi_v1','t2_shartnoma_saqla_v3','_t2_f2_tekshiruv_rol_v1','t2_membership_command_v3') loop
    if not f.prosecdef or f.proconfig is null then raise exception 'ACCEPT_FAIL: % security definer/search_path', f.proname; end if;
    if has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute') then raise exception 'ACCEPT_FAIL: % ochiq', f.proname; end if;
  end loop;
  if not has_function_privilege('service_role', 'public.t2_shartnoma_saqla_v3(bigint,text,text,text,numeric,numeric,numeric,numeric,text,integer,bigint,text,text,text,text,text,text,text,text,text,text,bigint,uuid)', 'execute') then
    raise exception 'ACCEPT_FAIL: t2_shartnoma_saqla_v3 service_role'; end if;
  raise notice 'ACCEPT_OK: 20270303210800 yozish darvozasi';
end $t$;
rollback;
