-- Qabul 20270212014500_t2_himoya_2_v1. Faqat tuzilma, huquq va YOZMAYDIGAN rad yo'llari. Oxirida ROLLBACK.
begin;
do $$
declare r record; v text; p text; d text; j jsonb; v_xato text;
begin
  -- 1. Trigger funksiyalari yopiq, triggerlar joyida.
  foreach v in array array['public.t2_ozi_royxat_shaxsiy_trg_v1()', 'public.t2_shartnoma_bog_izchil_trg()'] loop
    if has_function_privilege('anon', v, 'execute') or has_function_privilege('authenticated', v, 'execute') then
      raise exception 'HIMOYA_2_QABUL: % anon/authenticated ga ochiq', v; end if;
    if not exists (select 1 from pg_trigger t where t.tgfoid = to_regprocedure(v) and t.tgenabled <> 'D') then
      raise exception 'HIMOYA_2_QABUL: % triggeri yo''q', v; end if;
  end loop;
  -- 2. To'g'ridan yozish yo'q (20270212012100 ACC4 sharti shu yerda ham).
  foreach v in array array['public.t2_shartnoma_karta', 'public.t2_grafik_kalendar', 'public.t2_sorov_hujjat'] loop
    foreach p in array array['insert', 'update', 'delete', 'truncate'] loop
      if has_table_privilege('service_role', v, p) or has_table_privilege('anon', v, p) or has_table_privilege('authenticated', v, p) then
        raise exception 'HIMOYA_2_QABUL: % ga to''g''ridan % ochiq', v, p; end if;
    end loop;
  end loop;
  -- 3. Yangi funksiyalar: DEFINER, search_path, faqat service_role.
  for r in select * from (values
      ('public.t2_tolov_yoz_v2(bigint,bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)'),
      ('public.t2_aosr_yoz_v3(bigint,bigint,bigint,jsonb,bigint,integer,uuid,text)'),
      ('public._t2_f2_eski_yol_rad_v1(bigint,date,jsonb,uuid)')) t(sig)
  loop
    if to_regprocedure(r.sig) is null then raise exception 'HIMOYA_2_QABUL: % yo''q', r.sig; end if;
    if not exists (select 1 from pg_proc where oid = to_regprocedure(r.sig) and prosecdef and 'search_path=public, pg_temp' = any(proconfig)) then
      raise exception 'HIMOYA_2_QABUL: % DEFINER/search_path', r.sig; end if;
    if has_function_privilege('anon', r.sig, 'execute') or has_function_privilege('authenticated', r.sig, 'execute')
       or not has_function_privilege('service_role', r.sig, 'execute') then raise exception 'HIMOYA_2_QABUL: % grant', r.sig; end if;
  end loop;
  -- 4. Yamoqlar soni.
  for r in select * from (values
      ('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)', 1),
      ('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)', 1),
      ('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)', 3),
      ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)', 1)) t(sig, soni)
  loop
    d := pg_get_functiondef(r.sig::regprocedure);
    if (length(d) - length(replace(d, 'himoya_2_20270212014500 BOSH', ''))) / length('himoya_2_20270212014500 BOSH') <> r.soni then
      raise exception 'HIMOYA_2_QABUL: % bloklari', r.sig; end if;
  end loop;
  if to_regprocedure('public._t2_f2_oy_hujjat_bor_v1(bigint,date,uuid)') is null then
    raise notice 'HIMOYA_2_QABUL: 20270212014400 yordamchilari yo''q — eski F-2 yo''li avvalgidek ishlaydi';
  end if;
  -- 5. Yozmaydigan rad yo'llari (mavjud bo'lmagan id lar).
  j := public.t2_tolov_yoz_v2(-1, -1, 5, 'tolov', null, null, null, gen_random_uuid());
  if j->>'code' is distinct from 'SHARTNOMA_TOPILMADI' then raise exception 'HIMOYA_2_QABUL: tolov v2: %', j; end if;
  begin
    perform public.t2_aosr_yoz_v3(-1, -1, -1, '{}'::jsonb);
    v_xato := null;
  exception when others then v_xato := sqlstate; end;
  if v_xato is null then raise exception 'HIMOYA_2_QABUL: aosr v3 yaroqsiz aktorni o''tkazdi'; end if;
end $$;
rollback;
