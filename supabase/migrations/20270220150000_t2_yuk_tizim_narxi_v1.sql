-- Yukning tizim narxi (egasi so'rovi: «narxni tizim o'zi hisoblasin, t·km va yuk turiga ko'ra»). Hisob BITTA joyda — _t2_yb_narx_hisob.
-- Formula: narx = eng kattasi(to'lanadigan tonna × km × stavka, oldingi masofa pog'onasi oxiri, eng kam reys narxi) + tanlangan qo'shimcha qatorlar; yaxlitlanadi.
--   to'lanadigan tonna = eng kattasi(og'irlik, hajm × shu turdagi 1 m³ og'irligi, mashina sig'imi × eng kam yuklanish %).
-- Stavkalar: t2_yb_tarif (kompaniyaniki, bo'lmasa platforma sukuti). BOSHLANG'ICH STAVKA YOZILMAYDI: stavka yo'q bo'lsa narx ham yo'q (null, 0 emas).
-- Natija yuk qatoriga kirish qiymatlari va tarif versiyasi bilan BIR MARTA yoziladi; e'londan keyin qayta hisoblanmaydi. Hammasi QQS siz.
-- Buxgalteriya, token va komissiyaga TA'SIR QILMAYDI. Faqat service_role.

create table if not exists public.t2_yb_tarif (
  id bigserial primary key,
  kompaniya_id bigint references public.t2_kompaniya(id) on delete cascade, -- null = platforma sukuti
  versiya integer not null check (versiya >= 1),
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  qatorlar jsonb not null check (jsonb_typeof(qatorlar) = 'array'),
  yaratuvchi_id bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now()
);
create unique index if not exists t2_yb_tarif_versiya_uq on public.t2_yb_tarif (coalesce(kompaniya_id, 0), versiya);
alter table public.t2_yb_tarif enable row level security;
revoke all on public.t2_yb_tarif from public, anon, authenticated;

-- Tarif tarixi o'zgarmaydi: tuzatish = yangi versiya (eski yuk narxi qaysi stavka bilan chiqqani doim ko'rinadi).
create or replace function public._t2_yb_tarif_ozgarmas() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin raise exception 'YB_TARIF_OZGARMAS' using errcode = '42501'; end $$;
drop trigger if exists t2_yb_tarif_ozgarmas on public.t2_yb_tarif;
create trigger t2_yb_tarif_ozgarmas before update on public.t2_yb_tarif for each row execute function public._t2_yb_tarif_ozgarmas();

alter table public.t2_yb_yuk
  add column if not exists tizim_narx_qqs_siz numeric(16, 2) check (tizim_narx_qqs_siz is null or tizim_narx_qqs_siz > 0),
  add column if not exists tizim_narx_hisob jsonb,
  add column if not exists platforma_narx_qqs_siz numeric(16, 2) check (platforma_narx_qqs_siz is null or platforma_narx_qqs_siz > 0);
comment on column public.t2_yb_yuk.tizim_narx_hisob is 'Tizim narxi: kirish, stavka, qoida, qo''shimcha qatorlar va tarif versiyasi. Faqat t2_yb_narx_yoz_v1 yozadi.';
comment on column public.t2_yb_yuk.platforma_narx_qqs_siz is 'Faqat platforma tarifi bo''yicha narx: narxi kelishiladigan yukda haydovchiga shu ko''rsatiladi (egasining o''z narxi savdodan oldin chiqmasin).';

-- Yuk ma'lumoti o'zgarsa eski narx qolmaydi.
create or replace function public._t2_yb_tizim_narx_eskirdi() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if (old.nom, old.yuk_turi, old.masofa_km, old.tonna, old.hajm_m3, old.mashina_sinf, old.a_lat, old.a_lng, old.b_lat, old.b_lng)
     is distinct from (new.nom, new.yuk_turi, new.masofa_km, new.tonna, new.hajm_m3, new.mashina_sinf, new.a_lat, new.a_lng, new.b_lat, new.b_lng) then
    new.tizim_narx_qqs_siz := null; new.tizim_narx_hisob := null; new.platforma_narx_qqs_siz := null;
  end if;
  return new;
end $$;
drop trigger if exists t2_yb_yuk_tizim_narx_eskirdi on public.t2_yb_yuk;
create trigger t2_yb_yuk_tizim_narx_eskirdi before update on public.t2_yb_yuk for each row execute function public._t2_yb_tizim_narx_eskirdi();

-- Yuk turi (tarif sinfi) material nomidan. Null = aniqlanmadi. Nom qaysi material bilan BOSHLANSA — o'sha («shag'al betonga» — sochma).
create or replace function public._t2_yb_yuk_sinfi(p_nom text) returns text
language sql immutable set search_path = public, pg_temp as $$
  with n as (select ' ' || translate(lower(coalesce(p_nom, '')), 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЎҚҒҲўқғҳё‘’ʻ`''', 'абвгдеежзийклмнопрстуфхцчшщъыьэюяукгхукгхе') || ' ' as s)
  select case
    when s ~ '^ *(щеб|песок|песч|грави|пгс|гпс|грунт|кум |шагал|тупрок|асфальт|керамзит|shcheb|sheben|scheben|qum |shagal|tuproq|graviy|pgs|gps|asfalt|keramzit)' then 'sochma'
    when s ~ '^ *(цемент|семент|sement|cement)([ ,.-]|$)' then 'qoplangan'
    when s ~ '(экскаватор|бульдозер|трактор|погрузчик|насос|трансформатор|генератор|котел|станок|оборудован|агрегат|компрессор|бетономеш|вентилятор| кран |ekskavator|buldozer|traktor|nasos|transformator|generator|qozon|stanok|uskuna|jihoz|kompressor)' then 'uskuna'
    when s ~ '(кирпич|гишт|газоблок|пеноблок|шлакоблок|газобетон|пенобетон|блок|плитк|кафел|брусчат|бордюр|gisht|blok|plitka|kafel|bruschat|bordyur|kirpich)' then 'gisht'
    when s ~ '(железобетон|темирбетон|temirbeton|ж/б|жби|балк|ферм|сва[йяи]|колонн|опор|панел|плит|брус|бревн|доск|лесомат|пиломат|егоч|тахта|plita|panel|ustun|balka|yogoch|taxta|kolonna|svay)' then 'uzun'
    when s ~ '(бетон|раствор|коришма|beton|qorishma|rastvor)' then 'beton'
    when s ~ '(армат|металл|сталь|пулат|швеллер|двутавр|уголок|профил|труб|кувур|проволок|сетка|лист|темир|железо|armatur|metall|polat|shveller|ugolok|profil|quvur|truba|setka|temir|stal)' then 'metall'
    when s ~ '(щеб|песок|грави|грунт|асфальт|шагал|shagal|qum | кум |tuproq|asfalt)' then 'sochma'
    when s ~ '(цемент|семент|гипс|извест|охак|шпакл|штукатур|сухая смесь|сухие смеси|мешк|копда|sement|cement|gips|ohak|shpakl|shtukatur|quruq qorishma|qopda)' then 'qoplangan'
  end from n
$$;

-- Mashina sig'imi (t) — buyurtma shaklidagi yorliqlar bilan bir xil (shipper.ts). Samosval/tent/ref sig'imi har xil: null (qoida qo'llanmaydi).
create or replace function public._t2_yb_mashina_sigimi(p_sinf text) returns numeric
language sql immutable set search_path = public, pg_temp as $$
  select case p_sinf when 'yengil' then 1 when 'kichik' then 3 when 'orta' then 10 when 'katta' then 20 end::numeric
$$;

-- Tarif: kompaniyaning oxirgi versiyasida shu yuk turi bo'lsa — u, bo'lmasa platformaniki. Topilmasa — qator yo'q.
create or replace function public._t2_yb_tarif_top(p_kompaniya_id bigint, p_sinf text) returns setof public.t2_yb_tarif
language sql stable security definer set search_path = public, pg_temp as $$
  select z.* from (
    (select t.* from public.t2_yb_tarif t where t.kompaniya_id = p_kompaniya_id order by t.versiya desc limit 1)
    union all
    (select t.* from public.t2_yb_tarif t where t.kompaniya_id is null order by t.versiya desc limit 1)) z
  where exists (select 1 from jsonb_array_elements(z.qatorlar) q where q ->> 'sinf' = p_sinf)
  order by (z.kompaniya_id is null) limit 1
$$;

-- YAGONA hisob. p_kompaniya_id null — faqat platforma tarifi.
create or replace function public._t2_yb_narx_hisob(p_kompaniya_id bigint, p_kirish jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tr public.t2_yb_tarif; v_turi text := coalesce(p_kirish ->> 'yuk_turi', 'sochma'); v_sinf text := p_kirish ->> 'sinf'; v_sm text;
  v_km numeric := public._t2_yb_son(p_kirish, 'km'); v_t numeric := public._t2_yb_son(p_kirish, 'tonna'); v_m3 numeric := public._t2_yb_son(p_kirish, 'hajm_m3');
  v_mash text := p_kirish ->> 'mashina_sinf'; v_m3t numeric; v_tt numeric; v_ts text := 'ogirlik'; v_x numeric; v_st numeric; v_dan numeric; v_pog numeric;
  v_hisob numeric; v_yul numeric; v_min numeric; v_qoida text := 'hisob'; v_qat jsonb := '[]'::jsonb; v_yoq jsonb := '[]'::jsonb; v_qosh numeric := 0; v_qadam numeric; v_r jsonb; k record;
begin
  if v_turi in ('xavfli', 'mo_rt') then return jsonb_build_object('narx', null, 'sabab', 'MAXSUS_YUK', 'kirish', p_kirish); end if;
  if v_sinf is not null then v_sm := 'qolda';
  elsif v_turi = 'negabarit' then v_sinf := 'uzun'; v_sm := 'yuk_turi';
  else
    v_sinf := public._t2_yb_yuk_sinfi(p_kirish ->> 'nom'); v_sm := 'nom';
    if v_sinf is null then v_sinf := 'boshqa'; v_sm := 'aniqlanmadi'; end if;
  end if;
  v_r := jsonb_build_object('narx', null, 'sinf', v_sinf, 'sinf_manba', v_sm, 'km', v_km, 'taxminiy', (p_kirish ->> 'km_manba') is distinct from 'yol',
    'tonna', v_t, 'kirish', p_kirish);
  select * into tr from public._t2_yb_tarif_top(p_kompaniya_id, v_sinf);
  if tr.id is null then return v_r || jsonb_build_object('sabab', 'TARIF_YOQ'); end if;
  v_r := v_r || jsonb_build_object('tarif', jsonb_build_object('id', tr.id, 'versiya', tr.versiya, 'manba', case when tr.kompaniya_id is null then 'platforma' else 'kompaniya' end));
  if v_km is null or v_km <= 0 then return v_r || jsonb_build_object('sabab', 'MASOFA_YOQ'); end if;

  -- To'lanadigan tonna: yengil, lekin joy egallaydigan yuk mashina o'rni uchun to'laydi.
  v_m3t := public._t2_yb_son(tr.params, 'm3_' || v_sinf);
  if v_t is not null and v_t > 0 then v_tt := v_t; end if;
  if v_m3 > 0 and v_m3t is not null then v_x := v_m3 * v_m3t; if v_tt is null or v_x > v_tt then v_tt := v_x; v_ts := 'hajm'; end if; end if;
  if v_tt is null then return v_r || jsonb_build_object('sabab', 'OGIRLIK_YOQ'); end if;
  v_x := public._t2_yb_mashina_sigimi(v_mash) * public._t2_yb_son(tr.params, 'min_yuklanish_foiz') / 100;
  if v_x > v_tt then v_tt := v_x; v_ts := 'mashina'; end if;
  v_tt := round(v_tt, 3);

  -- Stavka: aynan shu mashina uchun qatorlar bo'lsa — ular, bo'lmasa umumiy qatorlar. Pog'ona — km_dan <= km ning eng kattasi.
  with q as (select x ->> 'mashina_sinf' as m, public._t2_yb_son(x, 'km_dan') as dan, public._t2_yb_son(x, 'stavka_tkm') as st
             from jsonb_array_elements(tr.qatorlar) x where x ->> 'sinf' = v_sinf),
    g as (select dan, st, lead(dan) over (order by dan) as keyin from q
          where case when exists (select 1 from q where m = v_mash) then m = v_mash else m is null end)
  select (select st from g where dan <= v_km order by dan desc limit 1), (select dan from g where dan <= v_km order by dan desc limit 1),
         (select max(keyin * st) from g where keyin <= v_km) into v_st, v_dan, v_pog;
  if v_st is null then return v_r || jsonb_build_object('sabab', 'TARIF_YOQ'); end if;

  v_hisob := v_tt * v_km * v_st; v_yul := v_hisob;
  -- Uzoqroq reys yaqinroq reysdan arzon chiqmaydi: pastroq stavkali pog'ona oldingi pog'ona oxiridagi narxdan boshlanadi.
  if v_tt * v_pog > v_yul then v_yul := v_tt * v_pog; v_qoida := 'pogona'; end if;
  v_min := public._t2_yb_son(tr.params, 'min_reys');
  if v_min > v_yul then v_yul := v_min; v_qoida := 'minimum'; end if;

  -- Qo'shimchalar: faqat so'ralsa, alohida qator bilan. Narxi kiritilmagan bo'lsa qo'shilmaydi va nomi aytiladi.
  for k in select * from (values
      ('qaytish', case when p_kirish ->> 'qaytish' = 'true' then v_km end, public._t2_yb_son(tr.params, 'qaytish_km_narx')),
      ('yuklash', case when p_kirish ->> 'yuklash' = 'true' then 1 end, public._t2_yb_son(tr.params, 'yuklash_narx')),
      ('kutish', public._t2_yb_son(p_kirish, 'kutish_soat'), public._t2_yb_son(tr.params, 'kutish_soat_narx'))) v(tur, soni, birlik) where v.soni > 0 loop
    if k.birlik is null then v_yoq := v_yoq || to_jsonb(k.tur);
    else v_qat := v_qat || jsonb_build_object('tur', k.tur, 'soni', k.soni, 'birlik_narx', k.birlik, 'summa', k.soni * k.birlik); v_qosh := v_qosh + k.soni * k.birlik; end if;
  end loop;

  v_qadam := coalesce(public._t2_yb_son(tr.params, 'yaxlit_qadam'), 1);
  v_x := round((v_yul + v_qosh) / v_qadam) * v_qadam;
  if v_x <= 0 then v_x := v_qadam; end if;
  return v_r || jsonb_build_object('narx', v_x, 'sabab', null, 'tolanadigan_t', v_tt, 'tonna_sabab', v_ts, 'stavka_tkm', v_st, 'pogona_km', v_dan,
    'hisob', round(v_hisob), 'yol_narxi', round(v_yul), 'qoida', v_qoida, 'qoshimcha', v_qat, 'kiritilmagan', v_yoq, 'yaxlit_qadam', v_qadam,
    'mumkin', (select coalesce(jsonb_agg(m.tur), '[]'::jsonb) from (values ('qaytish', 'qaytish_km_narx'), ('yuklash', 'yuklash_narx'), ('kutish', 'kutish_soat_narx')) m(tur, kalit)
               where public._t2_yb_son(tr.params, m.kalit) is not null));
end $$;

-- Mijozdan kelgan tanlovlarni tozalash (tur ro'yxati, kutish chegarasi). Xato — kod matni, to'g'ri — null.
create or replace function public._t2_yb_narx_tanlov_xato(p jsonb) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p ->> 'sinf' is not null and p ->> 'sinf' <> all (array['sochma', 'beton', 'qoplangan', 'metall', 'gisht', 'uzun', 'uskuna', 'boshqa']) then 'YUK_SINFI_NOTOGRI'
    when p ->> 'mashina_sinf' is not null and p ->> 'mashina_sinf' <> all (array['yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref']) then 'SINF_NOTOGRI'
    when public._t2_yb_son(p, 'kutish_soat') not between 0 and 240 then 'KUTISH_NOTOGRI'
    when public._t2_yb_son(p, 'km') < 0 or public._t2_yb_son(p, 'km') > 20000 or public._t2_yb_son(p, 'tonna') < 0 or public._t2_yb_son(p, 'hajm_m3') < 0 then 'SON_NOTOGRI'
  end
$$;

-- 1. Oldindan ko'rish (hech narsa yozmaydi).
create or replace function public.t2_yb_narx_hisobla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_x text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  v_x := public._t2_yb_narx_tanlov_xato(p_data);
  if v_x is not null then return jsonb_build_object('ok', false, 'code', v_x); end if;
  return jsonb_build_object('ok', true, 'hisob', public._t2_yb_narx_hisob(p_kompaniya_id, jsonb_strip_nulls(jsonb_build_object(
    'nom', public._t2_yb_matn(p_data, 'nom', 200), 'yuk_turi', public._t2_yb_matn(p_data, 'yuk_turi', 20), 'sinf', p_data ->> 'sinf', 'mashina_sinf', p_data ->> 'mashina_sinf',
    'km', public._t2_yb_son(p_data, 'km'), 'km_manba', p_data ->> 'km_manba', 'tonna', public._t2_yb_son(p_data, 'tonna'), 'hajm_m3', public._t2_yb_son(p_data, 'hajm_m3'),
    'qaytish', p_data ->> 'qaytish', 'yuklash', p_data ->> 'yuklash', 'kutish_soat', public._t2_yb_son(p_data, 'kutish_soat')))));
end $$;

-- 2. Yukka yozish: qiymatlar yuk QATORIDAN olinadi (mijoz yuborgan narx qabul qilinmaydi). Qoralamada kirish yoki tarif o'zgarsa yangilanadi; e'londan keyin — o'zgarmaydi.
create or replace function public.t2_yb_narx_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; y public.t2_yb_yuk; v_x text; v_k jsonb; v_h jsonb; v_p jsonb; v_chiziq numeric;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'narx_yoz'); if v_t is not null then return v_t; end if;
  select * into y from public.t2_yb_yuk where id = public._t2_yb_son(p_data, 'yuk_id')::bigint and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'YUK_TOPILMADI'); end if;
  if y.holat <> 'qoralama' then
    if y.tizim_narx_hisob is not null then return jsonb_build_object('ok', true, 'yuk_id', y.id, 'hisob', y.tizim_narx_hisob, 'saqlangan', true); end if;
    return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', y.holat);
  end if;
  v_x := public._t2_yb_narx_tanlov_xato(p_data);
  if v_x is not null then return jsonb_build_object('ok', false, 'code', v_x); end if;
  -- Yo'l to'g'ri chiziqdan qisqa bo'lolmaydi (yaxlitlash uchun 5 % farq qoldiriladi).
  if y.a_lat is not null and y.a_lng is not null and y.b_lat is not null and y.b_lng is not null then
    v_chiziq := public._t2_yb_masofa_km(y.a_lat, y.a_lng, y.b_lat, y.b_lng);
    if y.masofa_km < v_chiziq * 0.95 - 0.1 then return jsonb_build_object('ok', false, 'code', 'MASOFA_NOTOGRI'); end if;
  end if;
  v_k := jsonb_strip_nulls(jsonb_build_object('nom', y.nom, 'yuk_turi', y.yuk_turi, 'sinf', p_data ->> 'sinf', 'mashina_sinf', to_jsonb(y) ->> 'mashina_sinf',
    'km', y.masofa_km, 'km_manba', p_data ->> 'km_manba', 'tonna', y.tonna, 'hajm_m3', y.hajm_m3, 'qaytish', p_data ->> 'qaytish', 'yuklash', p_data ->> 'yuklash',
    'kutish_soat', public._t2_yb_son(p_data, 'kutish_soat')));
  v_h := public._t2_yb_narx_hisob(p_kompaniya_id, v_k);
  v_p := case when v_h #>> '{tarif,manba}' = 'platforma' then v_h else public._t2_yb_narx_hisob(null, v_k) end;
  update public.t2_yb_yuk set tizim_narx_qqs_siz = public._t2_yb_son(v_h, 'narx'), tizim_narx_hisob = v_h, platforma_narx_qqs_siz = public._t2_yb_son(v_p, 'narx') where id = y.id;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'narx_yoz', jsonb_build_object('ok', true, 'yuk_id', y.id, 'hisob', v_h, 'saqlangan', false));
end $$;

-- 3. Haydovchi: ko'rinib turgan yuklarning tizim narxi. Ko'rinish sharti t2_yb_p5_yuk_egalari_v1 bilan bir xil.
--    Qat'iy narxli yuk (narxi yozilgan): yuk bilan saqlangan narx, ya'ni egasining o'z tarifi ustun; manbasi aytiladi. Narxi kelishiladigan yuk: FAQAT platforma narxi,
--    aks holda egasining o'z hisobi haydovchi narx aytishidan oldin oshkor bo'lardi. Stavka, qoidalar va hisob hech qachon berilmaydi.
create or replace function public.t2_yb_narx_belgi_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v_ids bigint[];
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'YB_TASHUVCHI_YOQ'); end if;
  if jsonb_typeof(p_data -> 'yuk_ids') is distinct from 'array' then return jsonb_build_object('ok', false, 'code', 'ROYXAT_NOTOGRI'); end if;
  select coalesce(array_agg(z.v::bigint), '{}'::bigint[]) into v_ids
    from (select x.v from jsonb_array_elements_text(p_data -> 'yuk_ids') x(v) where x.v ~ '^[0-9]{1,15}$' limit 100) z;
  return jsonb_build_object('ok', true, 'narxlar', coalesce((
    select jsonb_agg(jsonb_build_object('yuk_id', y.id, 'tizim_narx', n.narx, 'manba', n.manba, 'taxminiy', coalesce((y.tizim_narx_hisob ->> 'taxminiy')::boolean, true)) order by y.id)
    from public.t2_yb_yuk y
    cross join lateral (select y.narx_rejim = 'qat_iy' and y.narx_taklif_qqs_siz is not null and y.tizim_narx_qqs_siz is not null as ochiq) o
    cross join lateral (select case when o.ochiq then y.tizim_narx_qqs_siz else y.platforma_narx_qqs_siz end as narx,
      case when o.ochiq and y.tizim_narx_hisob -> 'tarif' ->> 'manba' = 'kompaniya' then 'kompaniya' else 'platforma' end as manba) n
    where y.id = any (v_ids) and n.narx is not null and (
      (y.holat in ('elon', 'takliflar') and (y.sana_gacha is null or y.sana_gacha >= current_date)
        and not exists (select 1 from public.t2_yb_navbat n where n.yuk_id = y.id and n.holat = 'faol'))
      or exists (select 1 from public.t2_yb_taklif t where t.yuk_id = y.id and t.tashuvchi_id = tsh.id)
      or exists (select 1 from public.t2_yb_navbat_taklif q where q.yuk_id = y.id and q.tashuvchi_id = tsh.id))), '[]'::jsonb));
end $$;

-- ───────────── Tarif: o'qish, saqlash, asos takliflari ─────────────
create or replace function public._t2_yb_tarif_json(p_kompaniya_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('versiya', t.versiya, 'params', t.params, 'qatorlar', t.qatorlar, 'yaratildi', t.yaratildi)
  from public.t2_yb_tarif t where t.kompaniya_id is not distinct from p_kompaniya_id order by t.versiya desc limit 1
$$;

create or replace function public._t2_yb_tarif_yoz(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kalit text; v_n numeric; v_params jsonb := '{}'::jsonb; v_q jsonb := '[]'::jsonb; r jsonb; v_ver integer; v_bor integer; v_id bigint;
begin
  if jsonb_typeof(p_data -> 'qatorlar') is distinct from 'array' or jsonb_array_length(p_data -> 'qatorlar') > 200 then return jsonb_build_object('ok', false, 'code', 'ROYXAT_NOTOGRI'); end if;
  foreach v_kalit in array array['min_reys', 'yaxlit_qadam', 'min_yuklanish_foiz', 'qaytish_km_narx', 'yuklash_narx', 'kutish_soat_narx',
      'm3_sochma', 'm3_beton', 'm3_qoplangan', 'm3_metall', 'm3_gisht', 'm3_uzun', 'm3_uskuna', 'm3_boshqa'] loop
    v_n := public._t2_yb_son(p_data, v_kalit); continue when v_n is null;
    -- 0 yozib bo'lmaydi: bo'sh = qoida yo'q
    if v_n <= 0 or v_n > 1000000000 or (v_kalit = 'min_yuklanish_foiz' and v_n > 100) or (v_kalit like 'm3\_%' and v_n > 20) then
      return jsonb_build_object('ok', false, 'code', 'TARIF_SON_NOTOGRI', 'maydon', v_kalit); end if;
    v_params := v_params || jsonb_build_object(v_kalit, v_n);
  end loop;
  for r in select x from jsonb_array_elements(p_data -> 'qatorlar') x loop
    if r ->> 'sinf' is null or public._t2_yb_narx_tanlov_xato(jsonb_build_object('sinf', r ->> 'sinf', 'mashina_sinf', nullif(r ->> 'mashina_sinf', ''))) is not null then
      return jsonb_build_object('ok', false, 'code', 'YUK_SINFI_NOTOGRI'); end if;
    if coalesce(public._t2_yb_son(r, 'stavka_tkm'), 0) <= 0 or public._t2_yb_son(r, 'stavka_tkm') > 1000000000 or coalesce(public._t2_yb_son(r, 'km_dan'), 0) not between 0 and 20000 then
      return jsonb_build_object('ok', false, 'code', 'TARIF_SON_NOTOGRI', 'maydon', r ->> 'sinf'); end if;
    v_q := v_q || jsonb_strip_nulls(jsonb_build_object('sinf', r ->> 'sinf', 'mashina_sinf', nullif(r ->> 'mashina_sinf', ''), 'km_dan', coalesce(public._t2_yb_son(r, 'km_dan'), 0),
      'stavka_tkm', public._t2_yb_son(r, 'stavka_tkm'), 'manba', case when r ->> 'manba' in ('smeta', 'reyslar') then r ->> 'manba' else 'qolda' end, 'manba_soni', public._t2_yb_son(r, 'manba_soni')));
  end loop;
  if exists (select 1 from jsonb_array_elements(v_q) x group by x ->> 'sinf', x ->> 'mashina_sinf', (x ->> 'km_dan')::numeric having count(*) > 1) then
    return jsonb_build_object('ok', false, 'code', 'TARIF_TAKROR'); end if;
  if exists (select 1 from jsonb_array_elements(v_q) x group by x ->> 'sinf', x ->> 'mashina_sinf' having min((x ->> 'km_dan')::numeric) > 0) then
    return jsonb_build_object('ok', false, 'code', 'TARIF_0_KM_KERAK'); end if;
  perform pg_advisory_xact_lock(hashtext('t2_yb_tarif'), coalesce(p_kompaniya_id, 0)::integer);
  select coalesce(max(versiya), 0) into v_bor from public.t2_yb_tarif where kompaniya_id is not distinct from p_kompaniya_id;
  v_ver := coalesce(public._t2_yb_son(p_data, 'versiya')::integer, 0);
  if v_ver <> v_bor then return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'versiya', v_bor); end if;
  insert into public.t2_yb_tarif (kompaniya_id, versiya, params, qatorlar, yaratuvchi_id) values (p_kompaniya_id, v_bor + 1, v_params, v_q, p_actor_id) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'versiya', v_bor + 1);
end $$;

-- Asos takliflari: TAYYOR stavka emas, odam ko'rib «olish» bosadi. Smeta — t·km qatorlaridagi haqiqiy narx; reyslar — tugagan reys narxi / (km × tonna).
-- p_kompaniya_id null — butun platforma: kamida 3 kompaniya bo'lsagina (bitta kompaniya narxi oshkor bo'lmasin); reyslar uchun yana kamida 20 ta reys.
create or replace function public._t2_yb_narx_asos(p_kompaniya_id bigint, p_smeta boolean) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with smeta as (
    select coalesce(public._t2_yb_yuk_sinfi(replace(q.nom, '↳ ТРАНСПОРТ: ', '')), 'boshqa') as sinf, q.narx as st, q.kompaniya_id as k, 'smeta'::text as manba
    from public.t2_qator q where p_smeta and q.transport_manba_qator_id is not null and q.versiya_holat = 'faol' and q.narx > 0
      and (p_kompaniya_id is null or q.kompaniya_id = p_kompaniya_id)),
  reys as (
    select coalesce(y.tizim_narx_hisob ->> 'sinf', public._t2_yb_yuk_sinfi(y.nom), 'boshqa') as sinf, b.narx_qqs_siz / (y.masofa_km * y.tonna) as st, y.kompaniya_id as k, 'reyslar'::text as manba
    from public.t2_yb_bron b join public.t2_yb_yuk y on y.id = b.yuk_id
    where b.holat in ('yetkazildi', 'yopildi') and y.masofa_km > 0 and y.tonna > 0 and y.yuk_turi not in ('xavfli', 'mo_rt')
      and (p_kompaniya_id is null or y.kompaniya_id = p_kompaniya_id)),
  g as (select z.manba, z.sinf, count(*) as soni, count(distinct z.k) as komp, round((percentile_cont(0.5) within group (order by z.st))::numeric) as mediana
        from (select * from smeta union all select * from reys) z group by 1, 2)
  select coalesce(jsonb_agg(jsonb_build_object('manba', manba, 'sinf', sinf, 'soni', soni, 'stavka_tkm', mediana, 'doira', case when p_kompaniya_id is null then 'platforma' else 'kompaniya' end)
      order by manba desc, sinf), '[]'::jsonb)
  from g where mediana > 0 and (p_kompaniya_id is not null or komp >= 3) and (p_kompaniya_id is not null or manba = 'smeta' or soni >= 20) and (manba = 'smeta' or soni >= 5)
$$;

create or replace function public.t2_yb_tarif_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  return jsonb_build_object('ok', true, 'tarif', public._t2_yb_tarif_json(p_kompaniya_id), 'platforma', public._t2_yb_tarif_json(null),
    'asos', public._t2_yb_narx_asos(p_kompaniya_id, true) || public._t2_yb_narx_asos(null, false),
    'yozish', public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.approve'));
end $$;

create or replace function public.t2_yb_tarif_saqla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_r jsonb;
begin
  if p_kompaniya_id is null then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.approve');
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'tarif_saqla'); if v_t is not null then return v_t; end if;
  v_r := public._t2_yb_tarif_yoz(p_kompaniya_id, p_actor_id, p_data);
  if not (v_r ->> 'ok')::boolean then return v_r; end if;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'tarif_saqla', v_r);
end $$;

create or replace function public.t2_yb_platforma_tarif_ol_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return jsonb_build_object('ok', true, 'tarif', public._t2_yb_tarif_json(null), 'platforma', null, 'asos', public._t2_yb_narx_asos(null, true), 'yozish', true);
end $$;

create or replace function public.t2_yb_platforma_tarif_saqla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_r jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'platforma_tarif_saqla'); if v_t is not null then return v_t; end if;
  v_r := public._t2_yb_tarif_yoz(null, p_actor_id, p_data);
  if not (v_r ->> 'ok')::boolean then return v_r; end if;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'platforma_tarif_saqla', v_r);
end $$;

revoke all on function public._t2_yb_tarif_ozgarmas() from public, anon, authenticated;
revoke all on function public._t2_yb_tizim_narx_eskirdi() from public, anon, authenticated;
revoke all on function public._t2_yb_yuk_sinfi(text) from public, anon, authenticated;
revoke all on function public._t2_yb_mashina_sigimi(text) from public, anon, authenticated;
revoke all on function public._t2_yb_tarif_top(bigint, text) from public, anon, authenticated;
revoke all on function public._t2_yb_narx_hisob(bigint, jsonb) from public, anon, authenticated;
revoke all on function public._t2_yb_narx_tanlov_xato(jsonb) from public, anon, authenticated;
revoke all on function public._t2_yb_tarif_json(bigint) from public, anon, authenticated;
revoke all on function public._t2_yb_tarif_yoz(bigint, bigint, jsonb) from public, anon, authenticated;
revoke all on function public._t2_yb_narx_asos(bigint, boolean) from public, anon, authenticated;
revoke all on function public.t2_yb_narx_hisobla_v1(bigint, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.t2_yb_narx_yoz_v1(bigint, bigint, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.t2_yb_narx_belgi_v1(bigint, jsonb) from public, anon, authenticated;
revoke all on function public.t2_yb_tarif_ol_v1(bigint, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.t2_yb_tarif_saqla_v1(bigint, bigint, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.t2_yb_platforma_tarif_ol_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_yb_platforma_tarif_saqla_v1(bigint, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.t2_yb_narx_hisobla_v1(bigint, bigint, jsonb) to service_role;
grant execute on function public.t2_yb_narx_yoz_v1(bigint, bigint, uuid, jsonb) to service_role;
grant execute on function public.t2_yb_narx_belgi_v1(bigint, jsonb) to service_role;
grant execute on function public.t2_yb_tarif_ol_v1(bigint, bigint, jsonb) to service_role;
grant execute on function public.t2_yb_tarif_saqla_v1(bigint, bigint, uuid, jsonb) to service_role;
grant execute on function public.t2_yb_platforma_tarif_ol_v1(bigint) to service_role;
grant execute on function public.t2_yb_platforma_tarif_saqla_v1(bigint, uuid, jsonb) to service_role;
