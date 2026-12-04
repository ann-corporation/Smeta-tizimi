-- ROLLBACK: 20270207000100_s0_baza_dieta_v1 (Q1/S0 baza dietasi).
-- 1) Ping RPC lari (p1, p2) va sozlama saqlash — oldingi (20261216400000 / 20261216410000) ta'riflari AYNAN qaytariladi.
-- 2) Yangi yordamchi/TTL funksiyalar va ikki cron job olib tashlanadi; joy_* sozlama qatorlari o'chiriladi.
-- t2_yb_joy ma'lumotlari tegilmaydi (TTL o'chirgan GPS qatorlari QAYTMAYDI — ular eski ping nuqtalari edi).
-- Migratsiyada o'z begin/commit YO'Q.

create or replace function public.t2_yb_p1_joy_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; b public.t2_yb_bron; j public.t2_yb_joy; v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng');
  v_an integer := public._t2_yb_son(p_data, 'aniqlik_m')::integer; v_iz jsonb; v_n integer;
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint and tashuvchi_id = tsh.id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat not in ('bron', 'yolda') then return jsonb_build_object('ok', false, 'code', 'REYS_FAOL_EMAS', 'holat', b.holat); end if;
  select * into j from public.t2_yb_joy where bron_id = b.id for update;
  v_iz := coalesce(j.iz, '[]'::jsonb); v_n := jsonb_array_length(v_iz);
  if v_n = 0 or public._t2_yb_masofa_km(((v_iz -> -1) ->> 0)::numeric, ((v_iz -> -1) ->> 1)::numeric, v_lat, v_lng) >= 0.15 then
    v_iz := v_iz || jsonb_build_array(jsonb_build_array(round(v_lat, 5), round(v_lng, 5), extract(epoch from now())::bigint));
  end if;
  if jsonb_array_length(v_iz) > 120 then
    select jsonb_agg(e order by ord) into v_iz from jsonb_array_elements(v_iz) with ordinality as t(e, ord) where ord % 2 = 1 or ord = jsonb_array_length(v_iz);
  end if;
  insert into public.t2_yb_joy (bron_id, lat, lng, aniqlik_m, vaqt, iz) values (b.id, v_lat, v_lng, v_an, now(), v_iz)
  on conflict (bron_id) do update set lat = excluded.lat, lng = excluded.lng, aniqlik_m = excluded.aniqlik_m, vaqt = excluded.vaqt, iz = excluded.iz;
  update public.t2_yb_tashuvchi set joy_lat = v_lat, joy_lng = v_lng, joy_vaqt = now() where id = tsh.id;
  return jsonb_build_object('ok', true, 'bron_id', b.id, 'iz_soni', jsonb_array_length(v_iz));
end $$;

create or replace function public.t2_yb_p2_joy_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; j public.t2_yb_joy; v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng');
  v_an integer := public._t2_yb_son(p_data, 'aniqlik_m')::integer; v_iz jsonb;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint;
  if not found or not public._t2_yb_p2_bron_ruxsat(b, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat not in ('bron', 'yolda') then return jsonb_build_object('ok', false, 'code', 'REYS_FAOL_EMAS', 'holat', b.holat); end if;
  select * into j from public.t2_yb_joy where bron_id = b.id for update;
  v_iz := coalesce(j.iz, '[]'::jsonb);
  if jsonb_array_length(v_iz) = 0 or public._t2_yb_masofa_km(((v_iz -> -1) ->> 0)::numeric, ((v_iz -> -1) ->> 1)::numeric, v_lat, v_lng) >= 0.15 then
    v_iz := v_iz || jsonb_build_array(jsonb_build_array(round(v_lat, 5), round(v_lng, 5), extract(epoch from now())::bigint));
  end if;
  if jsonb_array_length(v_iz) > 120 then
    select jsonb_agg(e order by ord) into v_iz from jsonb_array_elements(v_iz) with ordinality as t(e, ord) where ord % 2 = 1 or ord = jsonb_array_length(v_iz);
  end if;
  insert into public.t2_yb_joy (bron_id, lat, lng, aniqlik_m, vaqt, iz) values (b.id, v_lat, v_lng, v_an, now(), v_iz)
  on conflict (bron_id) do update set lat = excluded.lat, lng = excluded.lng, aniqlik_m = excluded.aniqlik_m, vaqt = excluded.vaqt, iz = excluded.iz;
  update public.t2_yb_tashuvchi set joy_lat = v_lat, joy_lng = v_lng, joy_vaqt = now() where id = b.tashuvchi_id and foydalanuvchi_id = p_actor_id;
  return jsonb_build_object('ok', true, 'bron_id', b.id, 'iz_soni', jsonb_array_length(v_iz));
end $$;

create or replace function public.t2_yb_p2_sozlama_saqla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_k text := public._t2_yb_matn(p_data, 'kalit', 60);
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'p2_sozlama'); if v_t is not null then return v_t; end if;
  if v_k is null or v_k not in ('stavka_tkm', 'min_tarif', 'narx_baza', 'narx_km_sinf', 'yuklash_narx', 'kutish_soat_narx', 'yaqin_radius_km', 'diapazon_foiz') then return jsonb_build_object('ok', false, 'code', 'KALIT_NOTOGRI'); end if;
  if not jsonb_exists(p_data, 'qiymat') then return jsonb_build_object('ok', false, 'code', 'QIYMAT_KERAK'); end if;
  update public.t2_yb_sozlama set qiymat = p_data -> 'qiymat', yangilandi = now() where kalit = v_k;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p2_sozlama', jsonb_build_object('ok', true, 'kalit', v_k));
end $$;

do $grant$ declare f text; begin
  foreach f in array array['public.t2_yb_p1_joy_v1(bigint,jsonb)', 'public.t2_yb_p2_joy_v1(bigint,jsonb)', 'public.t2_yb_p2_sozlama_saqla_v1(bigint,uuid,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2-cron-tarix-7kun') then perform cron.unschedule('t2-cron-tarix-7kun'); end if;
    if exists (select 1 from cron.job where jobname = 't2-yb-joy-tozala') then perform cron.unschedule('t2-yb-joy-tozala'); end if;
  end if;
end $cron$;

drop function if exists public.t2_yb_joy_tozala_v1(integer);
drop function if exists public._t2_yb_joy_yoz_v1(bigint, numeric, numeric, integer);
drop function if exists public._t2_yb_joy_siyrak_v1();
drop function if exists public._t2_yb_joy_param_v1(text, numeric);
delete from public.t2_yb_sozlama where kalit in ('joy_siyrak', 'joy_min_soniya', 'joy_min_metr', 'joy_iz_max', 'joy_ttl_kun');
