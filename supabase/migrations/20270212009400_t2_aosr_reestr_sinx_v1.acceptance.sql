-- Qabul 20270212009400.
-- A) Faqat o'qish: ustunlar, indeks, ko'rinish ustunlari, funksiya huquqlari.
-- B) DALIL: obyekt 153 / kompaniya 123 da BITTA tranzaksiyada 5 ta sintetik REYESTR qatori (dry_run, keyin haqiqiy yozish) va ROLLBACK.
--    Faqat obyekt 153 (kompaniya 123); boshqa obyekt/kompaniya (17 ham) o'qilmaydi va yozilmaydi. Hech narsa saqlanmaydi. Obyekt 153 yo'q bazada B o'tkaziladi.
--    Og'irlik: 5 qator x 1-2 indeksli o'qish; sort/hash yo'q. Fayl: psql -v ON_ERROR_STOP=1 -f ...
do $$
declare v_oid oid;
begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr' and column_name in ('generator_akt_id', 'generator_holat', 'generator_sinx')) <> 3 then
    raise exception 'AOSR_SINX: t2_aosr generator ustunlari yo''q';
  end if;
  if to_regclass('public.t2_aosr_generator_akt_uq') is null then raise exception 'AOSR_SINX: generator indeksi yo''q'; end if;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr_reestr_v2' and column_name in ('sinov', 'generator_akt_id', 'generator_holat', 'seriya_kod', 'materiallar_json')) <> 5 then
    raise exception 'AOSR_SINX: t2_aosr_reestr_v2 ustunlari to''liq emas';
  end if;
  if has_table_privilege('anon', 'public.t2_aosr_reestr_v2', 'select') or has_table_privilege('authenticated', 'public.t2_aosr_reestr_v2', 'select') then
    raise exception 'AOSR_SINX: t2_aosr_reestr_v2 anon/authenticated ga ochiq';
  end if;
  v_oid := to_regprocedure('public.t2_aosr_reestr_sinx_v1(bigint,bigint,bigint,jsonb,boolean,boolean,uuid)');
  if v_oid is null then raise exception 'AOSR_SINX: funksiya yo''q'; end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'AOSR_SINX: anon/authenticated ochiq'; end if;
  if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'AOSR_SINX: service_role yopiq'; end if;
  if public._t2_aosr_sana_matn_v1('23.09.2025') <> date '2025-09-23' or public._t2_aosr_sana_matn_v1('2025-09-23T00:00:00Z') <> date '2025-09-23'
     or public._t2_aosr_sana_matn_v1('____._______.2026') is not null or public._t2_aosr_sana_matn_v1('31.02.2026') is not null then
    raise exception 'AOSR_SINX: sana o''qish noto''g''ri';
  end if;
end $$;

begin;
do $$
declare v_a bigint; r jsonb; v_id bigint; v_raqam text; v_ver integer; v_n integer;
begin
  if not exists (select 1 from public.t2_obyekt where id = 153 and kompaniya_id = 123) then
    raise notice 'AOSR_SINX dalil: obyekt 153 (kompaniya 123) bu bazada yo''q - B bloki o''tkazib yuborildi';
    return;
  end if;
  select z.foydalanuvchi_id into v_a from public.t2_azolik z where z.kompaniya_id = 123 and z.holat = 'faol' and z.rol in ('boss', 'rahbar', 'director', 'admin', 'pto') order by z.foydalanuvchi_id limit 1;
  if v_a is null then raise exception 'AOSR_SINX dalil: yozish huquqli aktor yo''q'; end if;
  -- sintetik QURAI akti (raqam band bo'lmagan), keyin 5 qator: bog'lanadi / farq / topilmadi / noto'g'ri / takror
  v_raqam := 'SINX-' || to_char(clock_timestamp(), 'HH24MISSMS');
  r := public.t2_aosr_qoralama_v2(v_a, 123, 153, jsonb_build_array(jsonb_build_object('raqam', v_raqam, 'ish_nomi', 'Sinxron dalil', 'tugash_sana', '2026-10-01')), gen_random_uuid(), 'qabul');
  v_id := (r->'yaratildi'->0->>'aosr_id')::bigint;
  if v_id is null then raise exception 'dalil akti yaratilmadi: %', r; end if;
  r := public.t2_aosr_reestr_sinx_v1(v_a, 123, 153, jsonb_build_array(
         jsonb_build_object('act_id', 'ACT-QABUL-1', 'act_number', v_raqam, 'work_name', 'Sinxron dalil', 'start_date', '15.09.2026', 'end_date', '02.10.2026',
                            'comm_status', 'Подписано обеими сторонами', 'pdf_url', 'https://example.org/a.pdf'),
         jsonb_build_object('act_id', 'ACT-QABUL-2', 'act_number', v_raqam || '-yoq', 'work_name', 'Topilmaydi'),
         jsonb_build_object('act_id', 'ACT-QABUL-3', 'comm_status', 'noma''lum'),
         jsonb_build_object('act_id', 'ACT-QABUL-1', 'act_number', v_raqam)), false, true, null);
  if (r->>'ok')::boolean is not true or (r->>'dry_run')::boolean is not true then raise exception 'dry_run: %', r; end if;
  if (r->'soni'->>'yangilanadi')::int <> 1 or (r->'soni'->>'topilmadi')::int <> 1 or (r->'soni'->>'ziddiyat')::int <> 2 or (r->'soni'->>'farq')::int <> 1 then raise exception 'dry_run sonlari: %', r->'soni'; end if;
  if exists (select 1 from public.t2_aosr where id = v_id and generator_akt_id is not null) then raise exception 'dry_run yozib qo''ydi'; end if;
  select versiya into v_ver from public.t2_aosr where id = v_id;
  r := public.t2_aosr_reestr_sinx_v1(v_a, 123, 153, jsonb_build_array(
         jsonb_build_object('act_id', 'ACT-QABUL-1', 'act_number', v_raqam, 'start_date', '15.09.2026', 'end_date', '02.10.2026', 'comm_status', 'Подписано подрядчиком', 'pdf_url', 'https://example.org/a.pdf')),
         false, false, gen_random_uuid());
  if (r->>'ok')::boolean is not true then raise exception 'yozish: %', r; end if;
  select count(*) into v_n from public.t2_aosr where id = v_id and generator_akt_id = 'ACT-QABUL-1' and generator_holat = 'Подписано подрядчиком'
     and boshlanish_sana = date '2026-09-15' and tugash_sana = date '2026-10-01' and pdf_url = 'https://example.org/a.pdf' and versiya = v_ver + 1 and holat = 'yangi';
  if v_n <> 1 then raise exception 'yozish natijasi noto''g''ri (QURAI tugash_sana saqlanishi, bo''sh maydonlar to''ldirilishi kerak)'; end if;
  -- ikkinchi marta: o'zgarish yo'q -> yozuv yo'q
  r := public.t2_aosr_reestr_sinx_v1(v_a, 123, 153, jsonb_build_array(jsonb_build_object('act_id', 'ACT-QABUL-1', 'start_date', '15.09.2026', 'comm_status', 'Подписано подрядчиком')), false, false, gen_random_uuid());
  if (r->'soni'->>'yangilanadi')::int <> 0 then raise exception 'takroriy sinxron yozdi: %', r->'soni'; end if;
  raise notice 'AOSR_SINX dalil: OK (akt %, rollback qilinadi)', v_id;
end $$;
rollback;
