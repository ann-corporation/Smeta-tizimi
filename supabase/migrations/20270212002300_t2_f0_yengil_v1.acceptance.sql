-- F0 yengil acceptance. Migratsiya qo'llangandan KEYIN. Yozuv sinovlari tranzaksiya ichida va oxirida ROLLBACK (ma'lumot qolmaydi).
begin;
do $$
declare
  v_actor bigint; v_o bigint; v_o2 bigint; v_komp bigint; e0 text; e1 text; e2 text; e3 text; x2 text; t0 timestamptz; ms numeric;
  r record; n int; v_ok int := 0;
begin
  -- 1) tuzilma / ruxsat
  if to_regclass('public.t2_obyekt_jurnal_obyekt_id_ix') is null or to_regclass('public.t2_obyekt_jurnal_komp_id_ix') is null then raise exception 'F0: indeks yo''q'; end if;
  if to_regclass('public.t2_obyekt_versiya') is not null or exists (select 1 from pg_trigger where tgname='t2_obyekt_versiya_oshir' and not tgisinternal)
  then raise exception 'F0: hisoblagich/trigger bo''lmasligi kerak (yozuvchilarni serializatsiya qiladi)'; end if;
  if has_function_privilege('anon','public.t2_kesh_yengil_vorota_v1()','execute') or has_function_privilege('authenticated','public.t2_kesh_yengil_vorota_v1()','execute')
  then raise exception 'F0: vorota ochiq'; end if;
  if exists (select 1 from pg_extension where extname='pg_cron')
     and not exists (select 1 from cron.job where jobname='t2_kesh_yengil' and command like '%t2_kesh_yengil_vorota_v1%') then raise exception 'F0: cron darvozasiz'; end if;

  select f.id into v_actor from public.t2_foydalanuvchi f where f.holat='faol' and public.t2_platforma_superadmin(f.id) order by f.id limit 1;
  if v_actor is null then raise exception 'F0: acceptance actor yo''q'; end if;
  select obyekt_id into v_o from public.t2_qator group by obyekt_id order by count(*) desc limit 1;
  select kompaniya_id into v_komp from public.t2_obyekt where id = v_o;
  select id into v_o2 from public.t2_obyekt where kompaniya_id = v_komp and id <> v_o order by id limit 1;

  -- 2) O(1): eng katta obyektda ETag tez (eski ~2-8 s)
  t0 := clock_timestamp(); e0 := public.t2_obyekt_paket_muhr_v1(v_o, v_actor);
  ms := extract(epoch from clock_timestamp() - t0) * 1000;
  if ms > 500 then raise exception 'F0: muhr sekin % ms', ms; end if;
  if e0 !~ '^W/"t2-paket-1-[0-9a-f]{32}"$' then raise exception 'F0: muhr formati %', e0; end if;
  if e0 is distinct from public.t2_obyekt_paket_muhr_v1(v_o, v_actor) then raise exception 'F0: muhr barqaror emas'; end if;

  -- 3) har bir manba jadvalidagi o'zgarish (no-op UPDATE ham jurnalga tushadi) ETag ni o'zgartiradi. Tasdiqlangan hujjat qatorlari
  --    triggerlar bilan himoyalangan (UPDATE rad etiladi): bunday jadval o'tkazib yuboriladi (notice); t2_qator MAJBURIY.
  e1 := e0;
  for r in select * from (values
      ('t2_qator',  'update public.t2_qator set versiya = versiya where id = (select id from public.t2_qator where obyekt_id=$1 order by id limit 1)', true),
      ('t2_akt',    'update public.t2_akt set versiya = versiya where id = (select id from public.t2_akt where obyekt_id=$1 order by id limit 1)', false),
      ('t2_akt_qator', 'update public.t2_akt_qator set versiya = versiya where id = (select aq.id from public.t2_akt_qator aq join public.t2_akt a on a.id=aq.akt_id where a.obyekt_id=$1 order by aq.id limit 1)', false),
      ('t2_akt_podval', 'update public.t2_akt_podval set obyekt_id = obyekt_id where obyekt_id=$1', false),
      ('t2_svod_yaxlit', 'update public.t2_svod_yaxlit set obyekt_id = obyekt_id where obyekt_id=$1', false),
      ('t2_nakrutka_podval', 'update public.t2_nakrutka_podval set obyekt_id = obyekt_id where obyekt_id=$1', false),
      ('t2_smeta_versiya', 'update public.t2_smeta_versiya set obyekt_id = obyekt_id where obyekt_id=$1', false),
      ('t2_shartnoma_bog', 'update public.t2_shartnoma_bog set obyekt_id = obyekt_id where obyekt_id=$1', false),
      ('t2_nakrutka_koef (kompaniya)', 'update public.t2_nakrutka_koef set versiya = versiya where kompaniya_id=$1', false)
    ) v(nom, sql, majburiy)
  loop
    begin
      execute r.sql using case when r.nom like 't2_nakrutka_koef%' then v_komp else v_o end;
      get diagnostics n = row_count;
      if n = 0 then raise notice 'F0: % - qator yo''q, o''tkazildi', r.nom;
      else
        e2 := public.t2_obyekt_paket_muhr_v1(v_o, v_actor);
        if e2 = e1 then raise exception 'F0: % o''zgarishi ETag ni o''zgartirmadi', r.nom; end if;
        e1 := e2; v_ok := v_ok + 1;
      end if;
    exception when others then
      if sqlerrm like 'F0:%' or r.majburiy then raise; end if;
      raise notice 'F0: % - himoyalangan, o''tkazildi (%)', r.nom, sqlerrm;
    end;
  end loop;
  if v_ok < 1 then raise exception 'F0: hech bir jadval sinalmadi'; end if;
  -- obyekt nomi (jurnalda yo'q, muhrning o'zida)
  update public.t2_obyekt set nom = nom || ' x' where id = v_o;
  e2 := public.t2_obyekt_paket_muhr_v1(v_o, v_actor);
  if e2 = e1 then raise exception 'F0: obyekt nomi ETag ni o''zgartirmadi'; end if;

  -- 4) boshqa obyekt ETag i (kompaniya darajasidagi o'zgarishsiz) o'zgarmaydi: bu obyektdagi yozuv unga tegmaydi
  if v_o2 is not null then
    x2 := public.t2_obyekt_paket_muhr_v1(v_o2, v_actor);
    update public.t2_qator set versiya = versiya where id = (select id from public.t2_qator where obyekt_id=v_o order by id limit 1);
    if x2 is distinct from public.t2_obyekt_paket_muhr_v1(v_o2, v_actor) then raise exception 'F0: boshqa obyekt ETag i o''zgardi'; end if;
  end if;

  -- 5) jurnal tozalansa (tozala_v1 eski qatorlarni o'chiradi va chegarani OLDINGA suradi) ETag hech qaysi eski qiymatga qaytmaydi
  e3 := public.t2_obyekt_paket_muhr_v1(v_o, v_actor);
  delete from public.t2_obyekt_jurnal where obyekt_id = v_o;
  update public.t2_obyekt_jurnal_chegara set pastki = ((pastki::text::bigint) + 1)::text::xid8 where id = 1;
  x2 := public.t2_obyekt_paket_muhr_v1(v_o, v_actor);
  if x2 in (e0, e1, e2, e3) then raise exception 'F0: jurnal tozalash ETag ni eski qiymatga qaytardi'; end if;

  -- 6) darvoza: iflos navbat bo'sh va soat boshi emas bo'lsa 'toza'. Muhr paket funksiyasini chaqirmaydi: paket natijasi (pul) o'zgarmaydi.
  if not exists (select 1 from public.t2_obyekt_kesh_iflos) and extract(minute from now() at time zone 'UTC') >= 10
     and (public.t2_kesh_yengil_vorota_v1() ->> 'o_tkazildi') is distinct from 'toza' then raise exception 'F0: darvoza ishlamadi'; end if;
  raise notice 'F0 acceptance OK: muhr % ms, % jadval sinaldi', round(ms), v_ok;
end $$;
rollback;
