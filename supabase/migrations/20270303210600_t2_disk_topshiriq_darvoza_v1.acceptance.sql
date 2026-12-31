-- Qabul 20270303210600_t2_disk_topshiriq_darvoza_v1 (BEGIN..ROLLBACK; iz qolmaydi, ma'lumot o'qilmaydi).
begin;
do $t$ declare x text; r record; n integer; begin
  foreach x in array array['_t2_hm_tur_asos_v1(text)',
    '_t2_hm_nom_tur_v1(text)',
    '_t2_hm_maxfiy_turlar_v1(text[])', '_t2_hm_ochiq_tur_v1(text)', '_t2_hm_ozi_yopiq_v1(text[])', '_t2_hm_tur_yopiq_v1(text,text[])',
    '_t2_hm_azo_ruxsat_v1(bigint,bigint)',
    '_t2_hm_kalit_yopiq_v1(text,text[])',
    '_t2_hm_papka_yopiq_v1(bigint,text[])',
    '_t2_hujjat_yopiq_v1(bigint,text,text,text[])',
    '_t2_hm_fayl_yopiq_v1(bigint,text[],boolean)',
    '_t2_hm_fayl_tursiz_v1(bigint)',
    '_t2_hm_fayl_yashirin_v1(bigint,bigint,text[],boolean)',
    '_t2_hm_yopiq_v1(bigint,bigint,bigint)',
    '_t2_hm_qosha_oladi_v1(bigint,bigint)',
    '_t2_topshiriq_hammasi_v1(bigint,bigint)',
    '_t2_topshiriq_ijrochi_v1(bigint,bigint,bigint,bigint)',
    '_t2_topshiriq_meniki_v1(bigint,bigint,bigint,bigint,bigint,bigint)'] loop
    if to_regprocedure('public.' || x) is null then raise exception 'ACCEPT_FAIL: % yo''q', x; end if;
    if has_function_privilege('anon', 'public.' || x, 'execute') or has_function_privilege('authenticated', 'public.' || x, 'execute')
       or not has_function_privilege('service_role', 'public.' || x, 'execute') then raise exception 'ACCEPT_FAIL: % huquqi', x; end if;
  end loop;
  for r in select * from (values
    ('_t2_hm_daraja_v1', '_t2_hm_maxfiy_turlar_v1('), ('t2_hm_royxat_v1', '_t2_hm_yopiq_v1('), ('t2_hm_qidir_v1', '_t2_hm_yopiq_v1('), ('t2_hm_faoliyat_v1', '_t2_hm_yopiq_v1('),
    ('t2_hm_tizim_hujjat_v1', '_t2_hm_yopiq_v1('), ('t2_disk_yetim_royxat_v1', '_t2_hm_yopiq_v1('), ('t2_hm_yuklash_reserve_v1', '_t2_hm_qosha_oladi_v1('), ('t2_hm_taqdim_yarat_v1', 'TAQDIM_MAXFIY'),
    ('t2_disk_tizim_yoz_v1', '_t2_hm_yopiq_v1('), ('t2_document_canonical_get_v1', '_t2_hujjat_yopiq_v1('), ('t2_document_registry_v1', '_t2_hujjat_yopiq_v1('), ('t2_boss_documents_v1', '_t2_hujjat_yopiq_v1('),
    ('t2_fayl_explorer_v1', '_t2_hujjat_yopiq_v1('), ('t2_fayl_amal_v1', '_t2_hujjat_yopiq_v1('), ('t2_topshiriqlar_v1', '_t2_topshiriq_meniki_v1('), ('t2_topshiriqlar_bolim_v1', '_t2_topshiriq_meniki_v1('),
    ('t2_ochiq_savollar_v1', '_t2_topshiriq_meniki_v1('), ('t2_topshiriq_otish_v1', '_t2_topshiriq_ijrochi_v1('), ('_t2_kutilmoqda_asos', '_t2_topshiriq_ijrochi_v1(')) z(nom, belgi) loop
    select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and position(r.belgi in pg_get_functiondef(p.oid)) > 0;
    if n <> 1 then raise exception 'ACCEPT_FAIL: % darvozasiz', r.nom; end if;
    if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom
                and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then raise exception 'ACCEPT_FAIL: % ochiq', r.nom; end if;
  end loop;
  -- Rol ruxsatidan: ish haqi faqat payroll.read egasiga; kassirda kassa orderi yopiq emas.
  foreach x in array array['pto', 'prorab', 'usta', 'brigadir', 'omborchi', 'mexanik', 'kadr', 'taminotchi', 'haydovchi', 'kassir', 'qorovul', 'ishchi', 'geodezist', 'smetachi', 'bosh_muhandis', 'kuzatuvchi'] loop
    if not ('ish_haqi' = any (public._t2_hm_maxfiy_turlar_v1(public.t2_role_permissions_v2(x)))) then raise exception 'ACCEPT_FAIL: % ish haqini ko''radi', x; end if;
  end loop;
  foreach x in array array['boss', 'admin', 'rahbar', 'bugalter'] loop
    if 'ish_haqi' = any (public._t2_hm_maxfiy_turlar_v1(public.t2_role_permissions_v2(x))) then raise exception 'ACCEPT_FAIL: % ish haqini ko''rmaydi', x; end if;
  end loop;
  if to_regclass('public.t2_nashr_hujjat_ix') is null then raise exception 'ACCEPT_FAIL: indeks'; end if;
  raise notice 'ACCEPT_OK: 20270303210600 disk va topshiriq darvozasi';
end $t$;
rollback;
