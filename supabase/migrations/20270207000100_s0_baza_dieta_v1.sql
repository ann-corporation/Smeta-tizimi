-- Q1 / S0 «BAZA DIETASI» (S0-BAZA-DIETA-20261205). Free tarif 500 MB, baza 498 MB: o'sishni to'xtatish.
-- Ikki qism, hammasi qaytariladi (.rollback.sql), ma'lumot DROP QILINMAYDI (obuna/tarif qismi bu migratsiyada YO'Q):
--   1) t2_yb_joy (GPS): yozuv QOLADI, lekin siyrak va chegaralangan. Yozish faqat faol reysda (bron|yolda — avvalgidek);
--      ikki saqlangan nuqta orasida >= joy_min_soniya VA/YOKI >= joy_min_metr bo'lmasa — YOZILMAYDI (ping tashlab yuboriladi);
--      iz (jsonb) uzunligi joy_iz_max bilan chegaralangan; joy_ttl_kun dan eski qatorlar kunlik cron bilan tozalanadi.
--      Sozlamalar mavjud t2_yb_sozlama jadvalida (yangi jadval YO'Q). joy_siyrak=false -> eski xatti-harakat (har ping upsert,
--      iz >=150 m, 120 nuqta) aynan qaytadi. Default: siyrak YOQILGAN.
--      Eslatma: jadval hozir 32 kB (har reys uchun BITTA qator, row-per-ping emas) — bu ishning foydasi o'sishni oldini olish
--      (har ping tashuvchi qatorini ham yangilardi: dead tuple/WAL), hozirgi MB tejami ~0.
--   2) cron.job_run_details: 7 kundan eski qatorlar kunlik o'chiriladi (~3 MB; pg_cron tarixi cheksiz o'sadi).
--      Prod'da 'cron-tarix-tozala' (23:15 UTC) nomli job allaqachon bor, uning buyrug'i repo migratsiyalarida YO'Q (qo'lda yaratilgan);
--      shuning uchun unga TEGILMAYDI, alohida nomli job qo'shiladi (qaysi biri qattiqroq bo'lsa o'sha ishlaydi, o'chirish idempotent).
-- Migratsiyada o'z begin/commit YO'Q (qo'llovchi o'raydi).

-- ───────────── 1a. Sozlamalar (mavjud t2_yb_sozlama; qiymat ustiga yozilmaydi) ─────────────
insert into public.t2_yb_sozlama (kalit, qiymat, izoh) values
  ('joy_siyrak',     'true'::jsonb, 'GPS siyrak rejimi. true: ping faqat joy_min_soniya YOKI joy_min_metr oshganda yoziladi, iz joy_iz_max bilan chegaralanadi. false: eski rejim (har ping upsert, iz >=150 m, 120 nuqta).'),
  ('joy_min_soniya', '60'::jsonb,   'Siyrak rejim: ikki saqlangan joy orasida eng kam soniya (shu vaqtdan oldin YOKI joy_min_metr dan kam siljish — yozilmaydi).'),
  ('joy_min_metr',   '200'::jsonb,  'Siyrak rejim: eng kam siljish, metr (iz nuqtasi ham shu masofada qo''shiladi).'),
  ('joy_iz_max',     '120'::jsonb,  'Siyrak rejim: iz jsonb ning eng ko''p nuqta soni (10..1000; oshsa har ikkinchisi tashlanadi).'),
  ('joy_ttl_kun',    '30'::jsonb,   'GPS qatorlari saqlanish muddati, kun (kunlik cron t2_yb_joy_tozala_v1 eskisini o''chiradi). 0 = tozalash o''chirilgan.')
on conflict (kalit) do nothing;

-- ───────────── 1b. Yordamchilar (faqat service_role) ─────────────
create or replace function public._t2_yb_joy_param_v1(p_kalit text, p_default numeric) returns numeric
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v numeric;
begin
  begin v := (public._t2_yb_param(p_kalit) #>> '{}')::numeric; exception when others then v := null; end;
  return coalesce(v, p_default);
end $$;

create or replace function public._t2_yb_joy_siyrak_v1() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(coalesce(public._t2_yb_param('joy_siyrak') #>> '{}', 'true')) not in ('false', 'f', '0', 'off', 'no')
$$;

-- Yagona yozuvchi: ikkala ping RPC (p1, p2) shuni chaqiradi. Qaytaradi {yozildi, iz_soni}.
create or replace function public._t2_yb_joy_yoz_v1(p_bron_id bigint, p_lat numeric, p_lng numeric, p_an integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.t2_yb_joy; v_bor boolean; v_iz jsonb; v_siyrak boolean := public._t2_yb_joy_siyrak_v1();
  v_min_s numeric; v_min_m numeric := 150; v_cap integer := 120; v_dist_m numeric;
begin
  select * into j from public.t2_yb_joy where bron_id = p_bron_id for update;
  v_bor := found;
  v_iz := coalesce(j.iz, '[]'::jsonb);
  if v_siyrak then
    v_min_s := greatest(0, public._t2_yb_joy_param_v1('joy_min_soniya', 60));
    v_min_m := greatest(0, public._t2_yb_joy_param_v1('joy_min_metr', 200));
    v_cap := least(1000, greatest(10, public._t2_yb_joy_param_v1('joy_iz_max', 120)::integer));
    if v_bor then
      v_dist_m := public._t2_yb_masofa_km(j.lat, j.lng, p_lat, p_lng) * 1000;
      if extract(epoch from (now() - j.vaqt)) < v_min_s and v_dist_m < v_min_m then
        return jsonb_build_object('yozildi', false, 'iz_soni', jsonb_array_length(v_iz));
      end if;
    end if;
  end if;
  if jsonb_array_length(v_iz) = 0 or public._t2_yb_masofa_km(((v_iz -> -1) ->> 0)::numeric, ((v_iz -> -1) ->> 1)::numeric, p_lat, p_lng) >= v_min_m / 1000.0 then
    v_iz := v_iz || jsonb_build_array(jsonb_build_array(round(p_lat, 5), round(p_lng, 5), extract(epoch from now())::bigint));
  end if;
  if jsonb_array_length(v_iz) > v_cap then
    select jsonb_agg(e order by ord) into v_iz from jsonb_array_elements(v_iz) with ordinality as t(e, ord) where ord % 2 = 1 or ord = jsonb_array_length(v_iz);
  end if;
  insert into public.t2_yb_joy (bron_id, lat, lng, aniqlik_m, vaqt, iz) values (p_bron_id, p_lat, p_lng, p_an, now(), v_iz)
  on conflict (bron_id) do update set lat = excluded.lat, lng = excluded.lng, aniqlik_m = excluded.aniqlik_m, vaqt = excluded.vaqt, iz = excluded.iz;
  return jsonb_build_object('yozildi', true, 'iz_soni', jsonb_array_length(v_iz));
end $$;

-- ───────────── 1c. Ping RPC lar (imzo, security definer, search_path, service_role — O'ZGARMAGAN) ─────────────
create or replace function public.t2_yb_p1_joy_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; b public.t2_yb_bron; v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng');
  v_an integer := public._t2_yb_son(p_data, 'aniqlik_m')::integer; v_r jsonb;
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint and tashuvchi_id = tsh.id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat not in ('bron', 'yolda') then return jsonb_build_object('ok', false, 'code', 'REYS_FAOL_EMAS', 'holat', b.holat); end if;
  v_r := public._t2_yb_joy_yoz_v1(b.id, v_lat, v_lng, v_an);
  if (v_r ->> 'yozildi')::boolean then
    update public.t2_yb_tashuvchi set joy_lat = v_lat, joy_lng = v_lng, joy_vaqt = now() where id = tsh.id;
    return jsonb_build_object('ok', true, 'bron_id', b.id, 'iz_soni', (v_r ->> 'iz_soni')::integer);
  end if;
  return jsonb_build_object('ok', true, 'bron_id', b.id, 'iz_soni', (v_r ->> 'iz_soni')::integer, 'yozildi', false);
end $$;

create or replace function public.t2_yb_p2_joy_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng');
  v_an integer := public._t2_yb_son(p_data, 'aniqlik_m')::integer; v_r jsonb;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint;
  if not found or not public._t2_yb_p2_bron_ruxsat(b, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat not in ('bron', 'yolda') then return jsonb_build_object('ok', false, 'code', 'REYS_FAOL_EMAS', 'holat', b.holat); end if;
  v_r := public._t2_yb_joy_yoz_v1(b.id, v_lat, v_lng, v_an);
  if (v_r ->> 'yozildi')::boolean then
    update public.t2_yb_tashuvchi set joy_lat = v_lat, joy_lng = v_lng, joy_vaqt = now() where id = b.tashuvchi_id and foydalanuvchi_id = p_actor_id;
    return jsonb_build_object('ok', true, 'bron_id', b.id, 'iz_soni', (v_r ->> 'iz_soni')::integer);
  end if;
  return jsonb_build_object('ok', true, 'bron_id', b.id, 'iz_soni', (v_r ->> 'iz_soni')::integer, 'yozildi', false);
end $$;

-- ───────────── 1d. Sozlama saqlash: yangi joy_* kalitlari qabul qilinadi (qolgani avvalgidek) ─────────────
create or replace function public.t2_yb_p2_sozlama_saqla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_k text := public._t2_yb_matn(p_data, 'kalit', 60);
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'p2_sozlama'); if v_t is not null then return v_t; end if;
  if v_k is null or v_k not in ('stavka_tkm', 'min_tarif', 'narx_baza', 'narx_km_sinf', 'yuklash_narx', 'kutish_soat_narx', 'yaqin_radius_km', 'diapazon_foiz',
       'joy_siyrak', 'joy_min_soniya', 'joy_min_metr', 'joy_iz_max', 'joy_ttl_kun') then return jsonb_build_object('ok', false, 'code', 'KALIT_NOTOGRI'); end if;
  if not jsonb_exists(p_data, 'qiymat') then return jsonb_build_object('ok', false, 'code', 'QIYMAT_KERAK'); end if;
  if v_k = 'joy_siyrak' and jsonb_typeof(p_data -> 'qiymat') <> 'boolean' then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_k in ('joy_min_soniya', 'joy_min_metr', 'joy_iz_max', 'joy_ttl_kun') and (jsonb_typeof(p_data -> 'qiymat') <> 'number' or (p_data ->> 'qiymat')::numeric < 0) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  update public.t2_yb_sozlama set qiymat = p_data -> 'qiymat', yangilandi = now() where kalit = v_k;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p2_sozlama', jsonb_build_object('ok', true, 'kalit', v_k));
end $$;

-- ───────────── 1e. TTL tozalash (kunlik cron chaqiradi) ─────────────
-- Eski = oxirgi ping vaqti (vaqt) joy_ttl_kun dan oldin. Faqat arxivlanMAGAN (R2 ga ko'chirilmagan, metama'lumotsiz) qatorlar o'chiriladi;
-- arxivlangan qatorda iz allaqachon bo'sh, iz_km/iz_daqiqa qoladi (yetkazish tarixi uchun). Yangi (TTL ichidagi) qatorga tegilmaydi.
create or replace function public.t2_yb_joy_tozala_v1(p_kun integer default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kun integer := coalesce(p_kun, public._t2_yb_joy_param_v1('joy_ttl_kun', 30)::integer); v_n integer;
begin
  if v_kun is null or v_kun <= 0 then return jsonb_build_object('ok', true, 'ochirildi', 0, 'o_chirilgan', true); end if;
  with d as (
    delete from public.t2_yb_joy where bron_id in (
      select bron_id from public.t2_yb_joy
       where vaqt < now() - make_interval(days => v_kun) and not arxivlandi and iz_r2_kalit is null
       limit 5000)
    returning 1)
  select count(*) into v_n from d;
  return jsonb_build_object('ok', true, 'ochirildi', v_n, 'kun', v_kun);
end $$;

do $grant$ declare f text; begin
  foreach f in array array[
    'public._t2_yb_joy_param_v1(text,numeric)', 'public._t2_yb_joy_siyrak_v1()', 'public._t2_yb_joy_yoz_v1(bigint,numeric,numeric,integer)',
    'public.t2_yb_p1_joy_v1(bigint,jsonb)', 'public.t2_yb_p2_joy_v1(bigint,jsonb)', 'public.t2_yb_p2_sozlama_saqla_v1(bigint,uuid,jsonb)',
    'public.t2_yb_joy_tozala_v1(integer)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;

-- ───────────── 2 + 1f. pg_cron: GPS TTL va cron tarixi (idempotent: bor bo'lsa avval olib tashlanadi) ─────────────
-- UTC (Toshkent 04:xx): tungi oyna (22:00-00:00 UTC). Band minutlar: kesh 21-24/51-54, 22:30, 22:40, 23:05, 23:15 (cron-tarix-tozala), 23:35+.
do $cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise warning 'pg_cron yoqilmagan — S0 baza dietasi joblari yaratilmadi (SQL ko''rsatma uchun migratsiya sarlavhasiga qarang)';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 't2-cron-tarix-7kun') then perform cron.unschedule('t2-cron-tarix-7kun'); end if;
  perform cron.schedule('t2-cron-tarix-7kun', '10 23 * * *',
    $c$delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '7 days'$c$);
  if exists (select 1 from cron.job where jobname = 't2-yb-joy-tozala') then perform cron.unschedule('t2-yb-joy-tozala'); end if;
  perform cron.schedule('t2-yb-joy-tozala', '25 23 * * *', $c$select public.t2_yb_joy_tozala_v1()$c$);
end $cron$;
