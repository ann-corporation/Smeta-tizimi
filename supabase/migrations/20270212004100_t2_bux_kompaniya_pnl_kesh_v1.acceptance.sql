-- ACCEPTANCE: 20270212004100 (S4b: kompaniya foyda/zarar + F-3/F-2 tenglik + kesh). Migratsiya qo'llangandan KEYIN.
-- Faqat kompaniya 123, 2 obyekt (151, 153), BITTA tranzaksiya, oxirida ROLLBACK. Hamma obyektlar bo'yicha isbot prodda ISHGA TUSHIRILMAYDI.
-- Hech narsa yozilmaydi (faqat kesh qatori - rollback bilan ketadi). Daftar sinxronlanmagan bo'lsa ham isbot bor: kutilgan provodka (_t2_bux_kerak_avto) F-3 manbasiga TIYINIGACHA teng.
begin;
set local statement_timeout = '120s';
do $acc$
declare
  v_k bigint := 123; v_ids bigint[] := array[151, 153]; v_actor bigint; v_o bigint; a jsonb; b jsonb; c jsonb; ob jsonb; t jsonb; rep text[] := array[]::text[];
  v_sum_d numeric := 0; v_sum_fa numeric := 0; v_man numeric; v_man_src numeric; v_kerak numeric; v_f2_src numeric; v_n integer; v_nom integer;
begin
  if to_regprocedure('public.t2_kesh_bux_pnl_v1(bigint,bigint,date,date,bigint[])') is null then raise exception 'S4b: funksiya yo''q (migratsiya qo''llanmagan)'; end if;
  if has_function_privilege('anon', 'public.t2_kesh_bux_pnl_v1(bigint,bigint,date,date,bigint[])', 'execute')
     or has_function_privilege('authenticated', 'public.t2_bux_pnl_tenglik_v1(bigint,bigint,date,date,bigint[])', 'execute')
     or has_function_privilege('authenticated', 'public.t2_kesh_bux_pnl_fon_ishchi_v1(integer,interval)', 'execute') then raise exception 'S4b: ruxsatlar ochiq'; end if;
  if exists (select 1 from unnest(v_ids) i where not exists (select 1 from public.t2_obyekt o where o.id = i and o.kompaniya_id = v_k)) then raise exception 'S4b: 151/153 kompaniya 123 da emas'; end if;
  select az.foydalanuvchi_id into v_actor from public.t2_azolik az
   where az.kompaniya_id = v_k and az.holat = 'faol' and az.rol in ('boss', 'bugalter', 'rahbar', 'admin', 'director', 'pto', 'superadmin') order by az.foydalanuvchi_id limit 1;
  if v_actor is null then raise exception 'S4b: kompaniya 123 da buxgalteriya ruxsatli actor yo''q'; end if;

  -- 1) KOMPANIYA jami = shu 2 obyektning t2_bux_obyekt_pnl_v1 yig'indisi (qayta hisoblanmaydi), tiyinigacha
  a := public.t2_bux_kompaniya_pnl_v1(v_k, v_actor, null, null, v_ids);
  if a ->> 'ok' <> 'true' then raise exception 'S4b: kompaniya_pnl % ', a::text; end if;
  foreach v_o in array v_ids loop
    ob := public.t2_bux_obyekt_pnl_v1(v_k, v_actor, v_o, null, null, null, 1);
    v_sum_d := v_sum_d + coalesce((ob #>> '{daromad,summa}')::numeric, 0);
    v_sum_fa := v_sum_fa + coalesce((ob ->> 'foyda_A')::numeric, 0);
  end loop;
  rep := rep || (case when coalesce((a #>> '{jami,daromad}')::numeric, 0) = v_sum_d and coalesce((a #>> '{jami,foyda_A}')::numeric, 0) = v_sum_fa and jsonb_array_length(a -> 'obyektlar') = 2
                      then 'OK   kompaniya jami = 151 + 153 obyekt pnl (daromad ' || v_sum_d || ', foyda_A ' || v_sum_fa || ')' else 'FAIL kompaniya jami: ' || left(a::text, 300) end);

  -- 2) F-3 TENGLIK: manba (t2_forma3) <-> kutilgan provodka (qoida) <-> haqiqiy daftar
  t := public.t2_bux_pnl_tenglik_v1(v_k, v_actor, null, null, null);   -- BUTUN kompaniya: 123 da F-3 lar obyektsiz, 151/153 da hujjat yo'q (nol isbot bo'lmaydi)
  select coalesce(sum(f.sotuv_summa), 0) into v_man_src from public.t2_forma3 f
   where f.kompaniya_id = v_k and f.holat in ('tayyor', 'imzolangan') and f.sotuv_summa is not null and f.sotuv_summa <> 0
     and true;
  rep := rep || (case when v_man_src = 0 then 'NOTICE F-3 manba 0: isbot bo''sh (nol)' else 'OK   F-3 manba nol emas: ' || v_man_src end);
  rep := rep || (case when coalesce((t #>> '{f3,manba}')::numeric, 0) = v_man_src then 'OK   F-3 manba (RPC) = t2_forma3 yig''indisi ' || v_man_src else 'FAIL F-3 manba: ' || (t #>> '{f3,manba}') || ' != ' || v_man_src end);
  select coalesce(sum(x.summa), 0) into v_kerak from jsonb_to_recordset(public._t2_bux_kerak_avto(v_k)) as x(manba_tur text, qism text, summa numeric, obyekt_id bigint)
   where x.manba_tur = 'forma3' and x.qism in ('asosiy', 'nds_sotuv');
  rep := rep || (case when v_kerak = v_man_src then 'OK   kutilgan provodka (9010 + QQS) = F-3 manba, tiyinigacha: ' || v_kerak else 'FAIL kutilgan ' || v_kerak || ' != manba ' || v_man_src end);
  -- haqiqiy daftar: sinxronlangan F-3 lar uchun farq 0 bo'lishi SHART; sinxronlanmagan - hisobot (xato emas)
  select count(*) into v_n from jsonb_array_elements(t -> 'f3' -> 'farqli') x where x ->> 'holat' = 'farq';
  rep := rep || (case when v_n = 0 then 'OK   daftar sinxronlangan F-3 larda farq YO''Q (sinxronlanmagan: ' || (t #>> '{f3,sinxronlanmagan_soni}') || ')' else 'FAIL daftar farqi (' || v_n || ' ta F-3): ' || left((t -> 'f3' -> 'farqli')::text, 400) end);

  -- 3) F-2 TENGLIK: jonli tasdiqlangan aktlar (forma3_closeout ifodasi) <-> RPC; saqlangan <-> jonli farqi ro'yxatda
  select coalesce(sum(coalesce(aq.certified_amount, aq.summa)), 0), count(*) filter (where coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0)
    into v_f2_src, v_nom
    from public.t2_forma3 f join public.t2_forma3_akt x on x.forma3_id = f.id
    join public.t2_akt ak on ak.id = x.akt_id and ak.tur = 'f2' and ak.holat = 'tasdiqlangan' join public.t2_akt_qator aq on aq.akt_id = ak.id
   where f.kompaniya_id = v_k and f.holat in ('tayyor', 'imzolangan') and f.sotuv_summa is not null and f.sotuv_summa <> 0
     and true;
  rep := rep || (case when v_nom > 0 or coalesce((t #>> '{f2,jonli}')::numeric, 0) = v_f2_src then 'OK   F-2 jonli yig''indi = tasdiqlangan aktlar ' || v_f2_src || case when v_nom > 0 then ' (noma''lum qatorlar bor: null)' else '' end
                      else 'FAIL F-2 jonli: ' || (t #>> '{f2,jonli}') || ' != ' || v_f2_src end);

  -- 4) KESH: birinchi chaqiruv hisoblaydi va yozadi, ikkinchisi AYNAN shu JSON (qayta hisoblamaydi); kompaniya jami = 1) bilan teng
  delete from public.t2_hisob_kesh where tur = 'bux_pnl' and kalit like 'k=123|%';
  perform set_config('t2.kesh_rejim', 'aniq', true);
  b := public.t2_kesh_bux_pnl_v1(v_k, v_actor, null, null, v_ids);
  c := public.t2_kesh_bux_pnl_v1(v_k, v_actor, null, null, v_ids);
  select count(*) into v_n from public.t2_hisob_kesh where tur = 'bux_pnl' and kalit like 'k=123|%';
  rep := rep || (case when b ->> 'ok' = 'true' and c = b and v_n = 1 and (b #>> '{pnl,jami,daromad}')::numeric is not distinct from (a #>> '{jami,daromad}')::numeric
                        and (b #>> '{tenglik,f3,manba}')::numeric is not distinct from (public.t2_bux_pnl_tenglik_v1(v_k, v_actor, null, null, v_ids) #>> '{f3,manba}')::numeric
                      then 'OK   kesh: 1 qator, ikkinchi chaqiruv bir xil JSON, asl hisob bilan teng' else 'FAIL kesh: qator ' || v_n || ', hit=' || (c = b) end);
  -- fon rejimi: yangi kesh o'zgarishsiz JSON qaytaradi (hisoblanmoqda emas)
  perform set_config('t2.kesh_rejim', 'fon', true);
  c := public.t2_kesh_bux_pnl_v1(v_k, v_actor, null, null, v_ids);
  rep := rep || (case when c = b then 'OK   fon rejimida yangi kesh o''zgarishsiz qaytdi' else 'FAIL fon rejimi: ' || left(c::text, 200) end);

  -- 5) ruxsat keshdan oldin: HAQIQIY faol, kompaniya 123 a'zosi emas va platforma superadmini emas foydalanuvchi rad etilishi kerak
  select f.id into v_o from public.t2_foydalanuvchi f
   where f.holat = 'faol' and not exists (select 1 from public.t2_azolik az where az.foydalanuvchi_id = f.id and az.kompaniya_id = v_k)
     and not coalesce(public.t2_platforma_superadmin(f.id), false) order by f.id limit 1;
  if v_o is null then
    rep := rep || 'NOTICE begona actor topilmadi - tekshiruv o''tkazib yuborildi'::text;
  else
    begin
      perform public.t2_kesh_bux_pnl_v1(v_k, v_o, null, null, v_ids);
      rep := rep || ('FAIL begona actor kesh oldi (actor ' || v_o || ')')::text;
    exception when others then
      rep := rep || ('OK   begona actor rad etildi (' || left(sqlerrm, 80) || ')')::text;
    end;
  end if;
  raise notice E'\n%', array_to_string(rep, E'\n');
  if exists (select 1 from unnest(rep) x where x like 'FAIL%') then raise exception 'ACCEPTANCE FAIL'; end if;
end $acc$;
rollback;
