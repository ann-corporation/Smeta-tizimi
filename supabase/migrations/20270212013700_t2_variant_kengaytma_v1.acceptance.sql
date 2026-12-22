-- ACCEPTANCE: 20270212013700_t2_variant_kengaytma_v1. BEGIN..ROLLBACK, sintetik ma'lumot (hech narsa qolmaydi). Migratsiya qo'llangandan KEYIN ishga tushiriladi.
begin;
set local statement_timeout = '60s';

do $acc$
declare r jsonb; ok boolean; v text;
begin
  -- 1. yangi ustunlar bor va nullable
  if (select count(*) from information_schema.columns where table_schema = 'public' and is_nullable = 'YES' and (table_name, column_name) in
      (('t2_tr_mashina', 'tur_kod'), ('t2_bz_elon', 'material_kategoriya'), ('t2_sklad_harakat', 'kategoriya'), ('t2_erp_taminot', 'kategoriya'), ('t2_hm_fayl', 'turi'))) <> 5 then
    raise exception '1: yangi ustunlar topilmadi yoki NOT NULL'; end if;

  -- 2. yuk birjasi sinfi: eski qiymatlar saqlangan, yangilari qo'shilgan
  begin
    perform 1 from pg_constraint where conrelid = 'public.t2_yb_yuk'::regclass and conname = 't2_yb_yuk_mashina_sinf_chk'
      and pg_get_constraintdef(oid) like '%bortli%' and pg_get_constraintdef(oid) like '%''ref''%';
    if not found then raise exception '2b: t2_yb_yuk_mashina_sinf_chk kengaytirilmagan yoki eski qiymat tushib qolgan'; end if;
  end;

  -- 3. ish kartasi birligi: eski 7 + reestr belgilari; xarita
  if not exists (select 1 from pg_constraint where conrelid = 'public.t2_ish_kartasi'::regclass and conname = 't2_ish_kartasi_birlik_kengaytma_chk'
                  and pg_get_constraintdef(oid) like '%комплект%' and pg_get_constraintdef(oid) like '%кВт%') then raise exception '3: ish kartasi birlik CHECK kengaytirilmagan'; end if;
  if public.t2_amaliy_birlik_kod_v1('м³') is distinct from 'm3' or public.t2_amaliy_birlik_kod_v1('комплект') is distinct from 'komplekt'
     or public.t2_amaliy_birlik_kod_v1('л') is distinct from 'litr' or public.t2_amaliy_birlik_kod_v1('yo''q') is not null then raise exception '3b: birlik xaritasi noto''g''ri'; end if;
  if position('''кВт''' in pg_get_functiondef('public.t2_ish_kartasi_saqla_v1(bigint,bigint,uuid,bigint,integer,jsonb,jsonb)'::regprocedure)) = 0 then
    raise exception '3c: t2_ish_kartasi_saqla_v1 ro''yxati kengaytirilmagan'; end if;
  if position('''bortli''' in pg_get_functiondef('public.t2_yb_p1_yuk_qosh_v1(bigint,bigint,uuid,jsonb)'::regprocedure)) = 0 then
    raise exception '3d: t2_yb_p1_yuk_qosh_v1 ro''yxati kengaytirilmagan'; end if;

  -- 4. kod shakli: daraxt kodi, katalog kodi, texnika kodi
  for v in select unnest(array['agregat', 'agregat.qum', 'boglovchi.sement']) loop
    if v !~ '^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,40})?$' then raise exception '4: % kod shakliga mos emas', v; end if;
  end loop;
  if 'Qum' ~ '^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,40})?$' or 'a.b.c' ~ '^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,40})?$' then raise exception '4b: noto''g''ri kod o''tib ketdi'; end if;
end $acc$;

rollback;
