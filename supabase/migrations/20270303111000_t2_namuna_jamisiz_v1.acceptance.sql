-- Qabul 20270303111000 (namuna kompaniya jamlariga kirmaydi). 20270303110000 va shu migratsiya qo'llangandan KEYIN. Oddiy SQL: hammasi BEGIN..ROLLBACK ichida, hech narsa saqlanmaydi.
-- Test kompaniya/aktor bazadan o'zi tanlanadi: kompaniya 17 EMAS, faol, faol boss a'zosi bor va hozir namunasi YO'Q birinchi kompaniya (topilmasa - 2-4 bo'limlar o'tkazib yuboriladi, NOTICE).
begin;
-- 1. Tarkib: ko'rinishlar, trigger, funksiyalar va grantlar.
do $$ declare v_n int; begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_obyekt_jami' and column_name = 'namuna') then raise exception 't2_obyekt_jami.namuna YOQ'; end if;
  if pg_get_viewdef('public.t2_narx_markaz'::regclass) not like '%namuna%' then raise exception 't2_narx_markaz NAMUNANI SANAYDI'; end if;
  if (select coalesce(reloptions::text, '') from pg_class where oid = 'public.t2_narx_markaz'::regclass) not like '%security_invoker=true%' then raise exception 't2_narx_markaz SECURITY_INVOKER YOQOLGAN'; end if;
  if has_table_privilege('anon', 'public.t2_obyekt_jami', 'select') or has_table_privilege('authenticated', 'public.t2_obyekt_jami', 'select') or not has_table_privilege('service_role', 'public.t2_obyekt_jami', 'select') then raise exception 't2_obyekt_jami GRANT NOTOGRI'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_akt'::regclass and tgname = 't2_akt_namuna_guard' and tgenabled <> 'D') then raise exception 'TRIGGER YOQ'; end if;
  select count(distinct p.proname) into v_n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%namuna%' and p.proname in (
    '_t2_ai_bolaklar_v1', '_t2_ai_faktlar_v1', '_t2_bot_f2_kesh_v1', '_t2_kutilmoqda_asos', '_t2_moslash_hisob_v1',
    '_t2_mutaxassis_statistika', '_t2_narx_nazorat_smeta_v1', '_t2_narx_signal_tekshir_v1', '_t2_obuna_yuk_olchash_v1', '_t2_solishtiruv_yangila_ich',
    '_t2_yb_narx_asos', 't2_agent_fakt_v1', 't2_agent_qidiruv_v1', 't2_ai_umumiy', 't2_akt_reestr_kompaniya_v1',
    't2_aosr_yetishmaydi_v1', 't2_boshqaruv_kompaniyalar_v1', 't2_boshqaruv_manba_v1', 't2_boshqaruv_umumiy_v1', 't2_boss_dashboard_v1',
    't2_boss_decision_v1', 't2_bux_kompaniya_pnl_v1', 't2_dv_holat_v1', 't2_hujjat_paket_nomzod_v1', 't2_ish_joylarim_v1',
    't2_ish_turi_qidir_v1', 't2_kesh_pto_qarz_v1', 't2_kesh_raqam_nazorat_v1', 't2_mindmap_grafi', 't2_narx_anomaliya_v1',
    't2_narx_dinamika_rahbar_v1', 't2_narx_tajriba_v1', 't2_prorab_bugun_v1', 't2_rahbar_pult_v1', 't2_resurs_narx_taklif_v1',
    't2_resurs_qidir_v1', 't2_tajriba_obyekt_qatorlar_v1', 't2_tizim_xaritasi_v1');
  if v_n <> 38 then raise exception 'NAMUNA SHARTI % ta funksiyada (38 kerak)', v_n; end if;
end $$;
do $$ declare kid bigint; aid bigint; r jsonb; v_ob bigint; v_akt bigint; a jsonb; b jsonb; s text; begin
  select z.kompaniya_id, z.foydalanuvchi_id into kid, aid from public.t2_azolik z
    join public.t2_kompaniya k on k.id = z.kompaniya_id and k.faol join public.t2_foydalanuvchi u on u.id = z.foydalanuvchi_id and u.holat = 'faol'
   where z.rol = 'boss' and z.holat = 'faol' and z.kompaniya_id <> 17
     and not exists (select 1 from public.t2_obyekt o where o.kompaniya_id = z.kompaniya_id and o.namuna and o.holat <> 'bekor') order by z.id limit 1;
  if kid is null then raise notice 'test kompaniya topilmadi - 2-4 bo''limlar o''tkazib yuborildi'; return; end if;
  -- 2. Bir xil o'lchov namunagacha va namunadan keyin: farq bo'lmasligi shart.
  s := $q$select jsonb_build_object(
    'jami', (select jsonb_agg(jsonb_build_array(o.id, o.jami) order by o.id) from public.t2_obyekt_jami o where o.kompaniya_id = $1 and not o.namuna),
    'reestr', public.t2_akt_reestr_kompaniya_v1($1, $2, null),
    'bot_f2', (select jsonb_agg(to_jsonb(z)) from public._t2_bot_f2_kesh_v1($1) z),
    'moslash', (select jsonb_agg(to_jsonb(z)) from public._t2_moslash_hisob_v1($1) z),
    'narx_markaz', (select jsonb_agg(jsonb_build_array(z.nom_key, z.birlik_key, z.qator_soni) order by z.nom_key, z.birlik_key) from public.t2_narx_markaz z where z.kompaniya_id = $1),
    'yetishmaydi', public.t2_aosr_yetishmaydi_v1($2, $1),
    'pult', public.t2_rahbar_pult_v1($1, $2) -> 'jami',
    'ishlarim', public.t2_ish_joylarim_v1($2) -> 'ishlarim')$q$;
  execute s into a using kid, aid;
  r := public.t2_namuna_obyekt_yarat_v1(kid, aid, gen_random_uuid());
  if (r ->> 'ok')::boolean is not true then raise exception 'NAMUNA YARATILMADI: %', r; end if;
  v_ob := (r ->> 'obyekt_id')::bigint; v_akt := (r ->> 'akt_id')::bigint;
  update public.t2_qator set nom_key = coalesce(nom_key, upper(nom)), birlik_key = coalesce(birlik_key, upper(birlik)) where obyekt_id = v_ob and (nom_key is null or birlik_key is null);
  execute s into b using kid, aid;
  if a is distinct from b then
    raise exception 'NAMUNA JAMGA QOSHILDI: %', (select string_agg(k, ', ' order by k) from jsonb_object_keys(a) k where a -> k is distinct from b -> k);
  end if;
  -- 3. Namunaning o'zi ko'rinadi va hisoblanadi.
  if not exists (select 1 from public.t2_obyekt_jami where id = v_ob and namuna and jami = 491629000) then raise exception 'NAMUNA ROYXATDA KORINMAYDI'; end if;
  -- 4. Namuna F-2 si tasdiqlanmaydi.
  begin
    update public.t2_akt set holat = 'tasdiqlangan' where id = v_akt;
    raise exception 'NAMUNA F2 TASDIQLANDI';
  exception when check_violation then
    if sqlerrm not like 'NAMUNA_AKT:%' then raise; end if;
  end;
  raise notice 'namuna jamisiz qabuli: hammasi joyida (kompaniya %)', kid;
end $$;
rollback;
