-- KESH FON HISOB acceptance. Migratsiya qo'llangandan KEYIN. Faqat 2 obyekt (151, 153; kompaniya 123), BITTA tranzaksiya, oxirida ROLLBACK.
-- Hamma obyektlar bo'yicha isbot prodda ISHGA TUSHIRILMAYDI.
begin;
do $$
declare
  v_actor bigint; v_komp bigint := 123; v_o bigint; a jsonb; b jsonb; c jsonb; n int; w jsonb; v_kalit text;
begin
  if to_regclass('public.t2_hisob_navbat') is null then raise exception 'FON: navbat jadvali yo''q'; end if;
  if has_table_privilege('anon','public.t2_hisob_navbat','select') or has_table_privilege('authenticated','public.t2_hisob_navbat','select')
     or has_function_privilege('authenticated','public.t2_kesh_fon_ishchi_v1(integer,integer,interval)','execute')
     or has_function_privilege('anon','public.t2_kesh_navbatga_v1(bigint,bigint,jsonb,boolean)','execute')
  then raise exception 'FON: ruxsatlar ochiq'; end if;
  if exists (select 1 from pg_extension where extname='pg_cron') and not exists (select 1 from cron.job where jobname='t2_hisob_kesh_fon') then raise exception 'FON: cron yo''q'; end if;

  select f.id into v_actor from public.t2_foydalanuvchi f where f.holat='faol' and public.t2_platforma_superadmin(f.id) order by f.id limit 1;
  if v_actor is null then raise exception 'FON: actor yo''q'; end if;

  -- 1) 151: yangi kesh = asl funksiya natijasi (o'zgarishsiz JSON). Aniq rejim (to'g'ridan-to'g'ri ulanish) ichkarida hisoblaydi.
  v_o := 151;
  if not exists (select 1 from public.t2_obyekt where id = v_o and kompaniya_id = v_komp) then raise exception 'FON: 151 obyekt kompaniya 123 da emas'; end if;
  delete from public.t2_hisob_kesh where tur = 'nakopitelniy' and obyekt_id in (151, 153);
  perform set_config('t2.kesh_rejim', 'aniq', true);
  a := public.t2_nakopitelniy_v2(v_o, v_actor, null, 500, true, 0);
  b := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 500, true, 0);     -- miss: hisoblaydi va yozadi
  c := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 500, true, 0);     -- fresh hit
  if (a - 'generated_at') is distinct from (b - 'generated_at') or (a - 'generated_at') is distinct from (c - 'generated_at') then raise exception 'FON: 151 fresh hit asldan farq qildi'; end if;
  if c ? 'eskirgan' or c ? 'hisoblanmoqda' then raise exception 'FON: fresh hitda meta bor'; end if;

  -- 2) fon rejimi: 153 da kesh yo'q -> darhol {hisoblanmoqda} (ichkarida hisob YO'Q), navbatga tushadi
  v_o := 153;
  if not exists (select 1 from public.t2_obyekt where id = v_o and kompaniya_id = v_komp) then raise exception 'FON: 153 obyekt kompaniya 123 da emas'; end if;
  perform set_config('t2.kesh_rejim', 'fon', true);
  b := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 500, true, 0);
  if b->>'hisoblanmoqda' is distinct from 'true' or b->>'ok' <> 'true' then raise exception 'FON: kesh yo''q, hisoblanmoqda qaytmadi: %', left(b::text, 200); end if;
  v_kalit := format('d=%s|l=%s|f=%s|o=%s', '', '500', 'true', '0');
  if not exists (select 1 from public.t2_hisob_navbat where tur='nakopitelniy' and obyekt_id=153 and kalit=v_kalit and so_ralgan is not null) then raise exception 'FON: navbatga tushmadi'; end if;

  -- 3) ishchini BIR marta chaqirish: 153 keshga to'ldiriladi (og'ir bo'lsa ham bitta), keyin fon so'rovi fresh hit = asl funksiya
  update public.t2_hisob_navbat set oxirgi_urinish = now() where not (tur='nakopitelniy' and obyekt_id=153 and kalit=v_kalit);
  w := public.t2_kesh_fon_ishchi_v1();
  raise notice 'FON ishchi: %', w;
  if not exists (select 1 from public.t2_hisob_kesh where tur='nakopitelniy' and obyekt_id=153 and kalit=v_kalit) then raise exception 'FON: ishchi 153 ni keshga yozmadi (%)', w; end if;
  a := public.t2_nakopitelniy_v2(v_o, v_actor, null, 500, true, 0);
  b := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 500, true, 0);
  if (a - 'generated_at') is distinct from (b - 'generated_at') or b ? 'eskirgan' or b ? 'hisoblanmoqda' then raise exception 'FON: 153 fresh hit asldan farq qildi'; end if;
  if (select so_ralgan from public.t2_hisob_navbat where tur='nakopitelniy' and obyekt_id=153 and kalit=v_kalit) is not null then raise exception 'FON: so''rov yopilmadi'; end if;

  -- 4) debounce: yozuv yangi bo'lmasa ham darhol qayta hisoblanmaydi (oxirgi_urinish < 10 daqiqa)
  update public.t2_hisob_navbat set oxirgi_ms = 35000 where tur='nakopitelniy' and obyekt_id=153 and kalit=v_kalit;
  update public.t2_hisob_kesh set versiya = 'eski' where tur='nakopitelniy' and obyekt_id=153 and kalit=v_kalit;
  b := public.t2_kesh_nakopitelniy_v1(v_o, v_actor, null, 500, true, 0);
  if b->>'eskirgan' is distinct from 'true' or b->>'hisoblangan_vaqt' is null then raise exception 'FON: eskirgan meta yo''q'; end if;
  w := public.t2_kesh_fon_ishchi_v1();
  if jsonb_array_length(w->'ishlar') <> 0 then raise exception 'FON: debounce ishlamadi %', w; end if;
  update public.t2_hisob_navbat set oxirgi_urinish = now() - interval '11 minutes' where tur='nakopitelniy' and obyekt_id=153 and kalit=v_kalit;
  w := public.t2_kesh_fon_ishchi_v1();
  if jsonb_array_length(w->'ishlar') <> 1 then raise exception 'FON: debounce dan keyin qayta hisoblanmadi %', w; end if;

  -- 5) ruxsat keshdan oldin: a'zo bo'lmagan actor rad etiladi
  select f.id into v_o from public.t2_foydalanuvchi f
   where f.holat='faol' and not public.t2_platforma_superadmin(f.id) and not exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id=f.id and z.kompaniya_id=v_komp) order by f.id limit 1;
  if v_o is not null then
    begin perform public.t2_kesh_nakopitelniy_v1(153, v_o, null, 500, true, 0); raise exception 'FON: a''zo bo''lmagan o''qidi';
    exception when sqlstate '42501' then null; end;
  end if;

  -- 6) tasdiqlangan F-2 puli HAR DOIM aniq: akt summa paketi fon rejimida ham asl funksiya bilan teng, hisoblanmoqda/eskirgan yo'q
  select id into n from public.t2_akt where obyekt_id = 151 and tur in ('f2','fakt') order by id limit 1;
  if n is not null then
    a := jsonb_build_object('ok', true, 'akt_id', n, 'paket', (select x.paket from public._t2_summa_paket_v1(array[151::bigint], 'aktlar', array[n::bigint]) x limit 1));
    b := public.t2_kesh_akt_summa_v1(n, v_actor);
    if a is distinct from b or b ? 'eskirgan' or b ? 'hisoblanmoqda' then raise exception 'FON: akt summa aniq emas'; end if;
  end if;
end $$;
rollback;
