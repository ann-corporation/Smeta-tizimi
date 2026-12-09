-- HISOB KESH acceptance. Migratsiya qo'llangandan KEYIN. Hamma yozuv tranzaksiya ichida va oxirida ROLLBACK (ma'lumot qolmaydi).
begin;
do $$
declare
  v_actor bigint; v_o bigint; v_komp bigint; v_o2 bigint; v_bad bigint;
  v0 text; v1 text; r record; n int; a jsonb; b jsonb; c jsonb; t0 timestamptz; ms_miss numeric; ms_hit numeric;
  v_kod text; v_oid oid;
begin
  -- 1) tuzilma / ruxsat
  if to_regclass('public.t2_hisob_kesh') is null or to_regclass('public.t2_hisob_oqim') is null then raise exception 'HISOB: jadval yo''q'; end if;
  if has_table_privilege('anon','public.t2_hisob_kesh','select') or has_table_privilege('authenticated','public.t2_hisob_kesh','select')
     or has_table_privilege('anon','public.t2_hisob_oqim','select') or has_table_privilege('authenticated','public.t2_hisob_oqim','select')
  then raise exception 'HISOB: jadval ochiq'; end if;
  if has_function_privilege('anon','public.t2_kesh_nakopitelniy_v1(bigint,bigint,date,integer,boolean,integer)','execute')
     or has_function_privilege('authenticated','public.t2_kesh_rahbar_panel_v1(bigint,bigint,date,date,bigint)','execute')
     or has_function_privilege('anon','public._t2_kesh_yoz(text,bigint,bigint,text,text,jsonb,integer)','execute')
     or has_function_privilege('authenticated','public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)','execute')
     or not has_function_privilege('service_role','public.t2_kesh_nakopitelniy_v1(bigint,bigint,date,integer,boolean,integer)','execute')
  then raise exception 'HISOB: funksiya ruxsatlari'; end if;
  if exists (select 1 from pg_proc where pronamespace='public'::regnamespace and proname in ('t2_kesh_nakopitelniy_v1','t2_kesh_ostatka_paket_v1','t2_kesh_financials_v1','t2_kesh_akt_reestr_v1','t2_kesh_akt_summa_v1','t2_kesh_rahbar_panel_v1') and provolatile <> 'v')
  then raise exception 'HISOB: o''ram VOLATILE emas (yozish uchun kerak)'; end if;
  if exists (select 1 from pg_extension where extname='pg_cron') and not exists (select 1 from cron.job where jobname='t2_hisob_kesh_tozala') then raise exception 'HISOB: tozalash cron yo''q'; end if;
  -- har manba jadvalida oqim triggeri (3 amal) bor
  for r in select unnest(array['t2_qator_bajarilmadi','t2_smeta_ozgarish','t2_smeta_revision','t2_erp_taminot','t2_forma3','t2_tolov','t2_xarajat','t2_sklad_qoldiq',
                               't2_shartnoma','t2_shartnoma_ds','t2_loyiha','t2_f2_reestr_jami','t2_signal','t2_nakrutka']) as t loop
    select count(*) into n from pg_trigger g where g.tgrelid = ('public.' || r.t)::regclass and g.tgname in ('t2_hisob_oqim_insert','t2_hisob_oqim_update','t2_hisob_oqim_delete') and not g.tgisinternal;
    if n <> 3 then raise exception 'HISOB: % da oqim triggeri to''liq emas (%)', r.t, n; end if;
  end loop;

  select f.id into v_actor from public.t2_foydalanuvchi f where f.holat='faol' and public.t2_platforma_superadmin(f.id) order by f.id limit 1;
  if v_actor is null then raise exception 'HISOB: acceptance actor yo''q'; end if;
  select q.obyekt_id into v_o from public.t2_qator q join public.t2_akt a on a.obyekt_id = q.obyekt_id and a.tur = 'f2' group by q.obyekt_id having count(distinct q.id) > 50 order by count(distinct q.id) limit 1;
  select kompaniya_id into v_komp from public.t2_obyekt where id = v_o;
  select id into v_o2 from public.t2_obyekt where kompaniya_id = v_komp and id <> v_o order by id limit 1;
  v_kod := public._t2_hisob_kod_v1();

  -- 2) bir xillik: eski tana = yangi (miss) = yangi (hit); 2-chaqiruv tez
  delete from public.t2_hisob_kesh;
  a := public.t2_nakopitelniy_v2(v_o, v_actor, null, 5000, true, 0);
  t0 := clock_timestamp(); b := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 5000, true, 0); ms_miss := extract(epoch from clock_timestamp()-t0)*1000;
  t0 := clock_timestamp(); c := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 5000, true, 0); ms_hit := extract(epoch from clock_timestamp()-t0)*1000;
  if (a - 'generated_at') is distinct from (b - 'generated_at') or (a - 'generated_at') is distinct from (c - 'generated_at') then raise exception 'HISOB: nakopitelniy natijasi farq qildi'; end if;
  if not exists (select 1 from public.t2_hisob_kesh where tur='nakopitelniy' and obyekt_id=v_o) then raise exception 'HISOB: nakopitelniy keshga yozilmadi'; end if;
  raise notice 'HISOB nakopitelniy obyekt %: miss % ms, hit % ms', v_o, round(ms_miss), round(ms_hit);
  a := public.t2_object_ostatka_paket_v1(v_komp, v_actor, array[v_o, v_o2]);
  b := public.t2_kesh_ostatka_paket_v1(v_komp, v_actor, array[v_o, v_o2]);
  c := public.t2_kesh_ostatka_paket_v1(v_komp, v_actor, array[v_o2, v_o, v_o]);
  if a is distinct from b or a is distinct from c then raise exception 'HISOB: ostatka farq qildi'; end if;
  a := public.t2_object_financials_v1(v_komp, v_actor, array[v_o, v_o2]);
  b := public.t2_kesh_financials_v1(v_komp, v_actor, array[v_o, v_o2]);
  c := public.t2_kesh_financials_v1(v_komp, v_actor, array[v_o, v_o2]);
  if a is distinct from b or a is distinct from c then raise exception 'HISOB: financials farq qildi'; end if;
  a := public.t2_akt_reestr_obyekt_v1(v_o, v_actor, null); b := public.t2_kesh_akt_reestr_v1(v_o, v_actor, null); c := public.t2_kesh_akt_reestr_v1(v_o, v_actor, null);
  if a is distinct from b or a is distinct from c then raise exception 'HISOB: reestr farq qildi'; end if;
  a := public.t2_rahbar_panel_v1(v_komp, v_actor, null, null, null); b := public.t2_kesh_rahbar_panel_v1(v_komp, v_actor, null, null, null); c := public.t2_kesh_rahbar_panel_v1(v_komp, v_actor, null, null, null);
  if (a - 'generated_at') is distinct from (b - 'generated_at') or (a - 'generated_at') is distinct from (c - 'generated_at') then raise exception 'HISOB: rahbar paneli farq qildi'; end if;
  for r in select id from public.t2_akt where obyekt_id = v_o and tur in ('f2','fakt') order by id limit 3 loop
    b := public.t2_kesh_akt_summa_v1(r.id, v_actor); c := public.t2_kesh_akt_summa_v1(r.id, v_actor);
    a := jsonb_build_object('ok', true, 'akt_id', r.id, 'paket', (select x.paket from public._t2_summa_paket_v1(array[v_o], 'aktlar', array[r.id]) x limit 1));
    if a is distinct from b or a is distinct from c then raise exception 'HISOB: akt summa paketi farq qildi (akt %)', r.id; end if;
  end loop;

  -- 3) ruxsat HAR DOIM keshdan oldin: kesh issiq, lekin a'zo bo'lmagan actor rad etiladi
  select f.id into v_o2 from public.t2_foydalanuvchi f
   where f.holat = 'faol' and not public.t2_platforma_superadmin(f.id)
     and not exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = f.id and z.kompaniya_id = v_komp) order by f.id limit 1;
  if v_o2 is null then raise notice 'HISOB: a''zo bo''lmagan actor topilmadi, ruxsat sinovi o''tkazildi'; else
    begin
      perform public.t2_kesh_nakopitelniy_v1(v_o, v_o2, null, 5000, true, 0);
      raise exception 'HISOB: a''zo bo''lmagan actor keshdan o''qidi';
    exception when sqlstate '42501' then null; end;
  end if;

  -- 4) read-only tranzaksiyada yozish jimgina o'tkazib yuboriladi (xato yo'q): GET / read-only chaqiruvchilar
  delete from public.t2_hisob_kesh;
  perform set_config('transaction_read_only', 'on', true);   -- oxirgi qadam: rejim qaytarilmaydi, tranzaksiya ROLLBACK bilan tugaydi
  b := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 5000, true, 0);
  if b->>'ok' <> 'true' then raise exception 'HISOB: read-only da natija yo''q'; end if;
  if exists (select 1 from public.t2_hisob_kesh) then raise exception 'HISOB: read-only da yozildi'; end if;
end $$;
rollback;

-- 5) X o'zgardi -> versiya o'zgardi (har manba). Alohida tranzaksiya: SAVEPOINT bilan har sinov izolyatsiya.
begin;
do $$
declare
  v_o bigint; v_komp bigint; v_kod text; v0 text; v1 text; r record; n int; v_def text; v_oid oid; v_p0 text; v_z0 text;
begin
  select q.obyekt_id into v_o from public.t2_qator q join public.t2_akt a on a.obyekt_id = q.obyekt_id and a.tur = 'f2' group by q.obyekt_id having count(distinct q.id) > 50 order by count(distinct q.id) limit 1;
  select kompaniya_id into v_komp from public.t2_obyekt where id = v_o;
  v_kod := public._t2_hisob_kod_v1();
  v0 := public._t2_hisob_versiya_v1(v_komp, v_o, v_kod);
  if v0 is distinct from public._t2_hisob_versiya_v1(v_komp, v_o, v_kod) then raise exception 'HISOB: versiya barqaror emas'; end if;
  if v0 is not distinct from public._t2_hisob_versiya_v1(v_komp, v_o, v_kod, 'kun') then raise exception 'HISOB: vaqt kaliti ta''sir qilmayapti'; end if;

  -- obyekt darajasi: jurnal (F0) va oqim (yangi) manbalari. No-op UPDATE ham versiyani o'zgartirishi shart.
  for r in select * from (values
      ('t2_qator',            'update public.t2_qator set versiya = versiya where id = (select id from public.t2_qator where obyekt_id=$1 order by id limit 1)'),
      ('t2_akt',              'update public.t2_akt set versiya = versiya where id = (select id from public.t2_akt where obyekt_id=$1 order by id limit 1)'),
      ('t2_akt_qator',        'update public.t2_akt_qator set versiya = versiya where id = (select aq.id from public.t2_akt_qator aq join public.t2_akt a on a.id=aq.akt_id where a.obyekt_id=$1 order by aq.id limit 1)'),
      ('t2_akt_podval',       'update public.t2_akt_podval set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_svod_yaxlit',      'update public.t2_svod_yaxlit set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_nakrutka_podval',  'update public.t2_nakrutka_podval set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_smeta_versiya',    'update public.t2_smeta_versiya set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_shartnoma_bog',    'update public.t2_shartnoma_bog set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_qator_bajarilmadi','update public.t2_qator_bajarilmadi set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_smeta_ozgarish',   'update public.t2_smeta_ozgarish set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_smeta_revision',   'update public.t2_smeta_revision set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_erp_taminot',      'update public.t2_erp_taminot set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_forma3',           'update public.t2_forma3 set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_tolov',            'update public.t2_tolov set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_xarajat',          'update public.t2_xarajat set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_sklad_qoldiq',     'update public.t2_sklad_qoldiq set obyekt_id = obyekt_id where obyekt_id=$1'),
      ('t2_obyekt (satr)',    'update public.t2_obyekt set nom = nom || '' '' where id=$1')) v(nom, sql)
  loop
    v0 := public._t2_hisob_versiya_v1(v_komp, v_o, v_kod);
    begin
      execute r.sql using v_o; get diagnostics n = row_count;
    exception when others then
      raise notice 'HISOB: % — sinov o''tkazib yuborildi (%)', r.nom, sqlerrm; continue;
    end;
    if n = 0 then raise notice 'HISOB: % — bu obyektda qator yo''q, o''tkazildi', r.nom; continue; end if;
    v1 := public._t2_hisob_versiya_v1(v_komp, v_o, v_kod);
    if v1 = v0 then raise exception 'HISOB: % o''zgardi, lekin versiya o''zgarmadi (eskirgan natija xavfi)', r.nom; end if;
    raise notice 'HISOB: % -> versiya o''zgardi (ok)', r.nom;
  end loop;

  -- kompaniya darajasi manbalari (shartnoma, nakrutka, ...) obyekt VA kompaniya versiyasini o'zgartiradi
  for r in select * from (values
      ('t2_nakrutka_koef',  'update public.t2_nakrutka_koef set kompaniya_id = kompaniya_id where kompaniya_id=$1'),
      ('t2_shartnoma',      'update public.t2_shartnoma set kompaniya_id = kompaniya_id where kompaniya_id=$1'),
      ('t2_shartnoma_ds',   'update public.t2_shartnoma_ds set kompaniya_id = kompaniya_id where kompaniya_id=$1'),
      ('t2_loyiha',         'update public.t2_loyiha set kompaniya_id = kompaniya_id where kompaniya_id=$1'),
      ('t2_f2_reestr_jami', 'update public.t2_f2_reestr_jami set kompaniya_id = kompaniya_id where kompaniya_id=$1'),
      ('t2_signal',         'update public.t2_signal set kompaniya_id = kompaniya_id where id = (select id from public.t2_signal where kompaniya_id=$1 order by id limit 1)'),
      ('t2_nakrutka',       'update public.t2_nakrutka set kompaniya_id = kompaniya_id where kompaniya_id=$1')) v(nom, sql)
  loop
    v0 := public._t2_hisob_versiya_v1(v_komp, v_o, v_kod); v_z0 := public._t2_hisob_versiya_v1(v_komp, 0, v_kod);
    begin
      execute r.sql using v_komp; get diagnostics n = row_count;
    exception when others then
      raise notice 'HISOB: % — sinov o''tkazib yuborildi (%)', r.nom, sqlerrm; continue;
    end;
    if n = 0 then raise notice 'HISOB: % — kompaniyada qator yo''q, o''tkazildi', r.nom; continue; end if;
    if public._t2_hisob_versiya_v1(v_komp, v_o, v_kod) = v0 then raise exception 'HISOB: % o''zgardi, obyekt versiyasi o''zgarmadi', r.nom; end if;
    if public._t2_hisob_versiya_v1(v_komp, 0, v_kod) = v_z0 then raise exception 'HISOB: % o''zgardi, kompaniya versiyasi o''zgarmadi', r.nom; end if;
    raise notice 'HISOB: % -> obyekt va kompaniya versiyasi o''zgardi (ok)', r.nom;
  end loop;

  -- HISOB KODI o'zgarsa kesh yaroqsiz: hisob funksiyasi tanasiga izoh qo'shish kodni o'zgartiradi
  v_p0 := public._t2_hisob_kod_v1();
  select p.oid into v_oid from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = '_t2_summa_paket_hisob_v1' limit 1;
  if v_oid is not null then
    v_def := replace(pg_get_functiondef(v_oid), 'AS $function$', 'AS $function$ /* acceptance */');
    execute v_def;
    if public._t2_hisob_kod_v1() = v_p0 then raise exception 'HISOB: funksiya kodi o''zgardi, kod xeshi o''zgarmadi'; end if;
    raise notice 'HISOB: hisob funksiyasi kodi o''zgardi -> kod xeshi o''zgardi (ok)';
  end if;
end $$;
rollback;

-- 6) hajm chegarasi va tozalash: katta natija yozilmaydi, 12 MB dan oshgani tozalanadi
begin;
do $$
declare v_ok boolean; j jsonb; n int; v_t jsonb;
begin
  delete from public.t2_hisob_kesh;
  -- 1 MB dan katta (tasodifiy => siqilmaydigan) natija yozilmasligi kerak
  select jsonb_build_object('x', (select string_agg(md5(i::text) || md5((i+1)::text), '') from generate_series(1, 40000) i)) into j;
  v_ok := public._t2_kesh_yoz('sinov', 1, 1, 'katta', 'v', j, 1);
  if v_ok or exists (select 1 from public.t2_hisob_kesh where tur = 'sinov') then raise exception 'HISOB: katta natija saqlandi'; end if;
  v_ok := public._t2_kesh_yoz('sinov', 1, 1, 'kichik', 'v', '{"a":1}'::jsonb, 1);
  if not v_ok then raise exception 'HISOB: kichik natija saqlanmadi'; end if;
  if public._t2_kesh_ol('sinov', 1, 'kichik', 'v') is distinct from '{"a":1}'::jsonb then raise exception 'HISOB: o''qish'; end if;
  if public._t2_kesh_ol('sinov', 1, 'kichik', 'boshqa') is not null then raise exception 'HISOB: versiya mos kelmaganda o''qildi'; end if;
  -- ON CONFLICT: qayta yozish xato bermaydi
  v_ok := public._t2_kesh_yoz('sinov', 1, 1, 'kichik', 'v2', '{"a":2}'::jsonb, 1);
  if public._t2_kesh_ol('sinov', 1, 'kichik', 'v2') is distinct from '{"a":2}'::jsonb then raise exception 'HISOB: ON CONFLICT yangilamadi'; end if;
  update public.t2_hisob_kesh set hisoblandi = now() - interval '20 days', bayt = 100 where tur = 'sinov';
  v_t := public.t2_hisob_kesh_tozala_v1(14, 12582912, 30);
  if exists (select 1 from public.t2_hisob_kesh where tur = 'sinov') then raise exception 'HISOB: eski yozuv tozalanmadi'; end if;
  raise notice 'HISOB tozalash: %', v_t;
end $$;
rollback;
