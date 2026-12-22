-- ROLLBACK: 20270212013300_t2_yuk_taksi_navbat_v1
-- DIQQAT: t2_yb_manzil (obyekt/yetkazuvchi koordinatalari) va navbat yozuvlari yo'qoladi. Almashtirilgan 4 funksiya so'nggi oldingi ta'rifiga qaytadi:
--   _t2_yb_p2_yaqin_trg, t2_yb_p2_qabul_v1 (20261216410000), t2_yb_p1_yaqin_v1 (20261216400000), t2_yb_p2_sozlama_saqla_v1 (20270207000100). BEGIN/COMMIT yo'q.

-- 1. E'lon triggeri (20261216410000)
create or replace function public._t2_yb_p2_yaqin_trg() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rad numeric := coalesce((public._t2_yb_param('yaqin_radius_km') #>> '{}')::numeric, 150); v_ids bigint[];
begin
  if new.a_lat is null or new.a_lng is null then return new; end if;
  select coalesce(array_agg(q.foydalanuvchi_id), '{}'::bigint[]) into v_ids from (
    select t.foydalanuvchi_id from public.t2_yb_tashuvchi t
    where t.onlayn and t.holat = 'faol' and t.joy_lat is not null and t.foydalanuvchi_id <> new.yaratuvchi_id
      and public._t2_yb_masofa_km(t.joy_lat, t.joy_lng, new.a_lat, new.a_lng) <= v_rad
    order by public._t2_yb_masofa_km(t.joy_lat, t.joy_lng, new.a_lat, new.a_lng) limit 30) q;
  if coalesce(array_length(v_ids, 1), 0) > 0 then
    perform public._t2_yb_outbox(new, 'yuk.yaqin_yangi', new.yaratuvchi_id, md5('yaqin:' || new.id::text)::uuid, v_ids, jsonb_build_object('nom', new.nom));
  end if;
  return new;
exception when others then
  raise warning 't2_yb yaqin bildirishnoma xatosi: %', sqlerrm;
  return new;
end $$;

-- 2. Qabul (20261216410000)
create or replace function public.t2_yb_p2_qabul_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare y public.t2_yb_yuk;
begin
  select * into y from public.t2_yb_yuk where id = public._t2_yb_son(p_data, 'yuk_id')::bigint;
  if found then
    if y.yaratuvchi_id = p_actor_id
       or exists (select 1 from public.t2_azolik a where a.kompaniya_id = y.kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol')
       or exists (select 1 from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor_id and t.kompaniya_id = y.kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'OZ_YUKI');
    end if;
  end if;
  return public.t2_yb_p1_qabul_v1(p_actor_id, p_operation_id, p_data);
end $$;

-- 3. Yaqin yuklar (20261216400000)
create or replace function public.t2_yb_p1_yaqin_v1(p_actor_id bigint, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v_lat numeric := public._t2_yb_son(p_filtr, 'lat'); v_lng numeric := public._t2_yb_son(p_filtr, 'lng');
  v_rad numeric := least(greatest(coalesce(public._t2_yb_son(p_filtr, 'radius_km'), 150), 1), 1500);
  v_lim integer := least(greatest(coalesce(public._t2_yb_son(p_filtr, 'limit')::integer, 30), 1), 100); v_t numeric;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'YB_TASHUVCHI_YOQ'); end if;
  v_lat := coalesce(v_lat, tsh.joy_lat); v_lng := coalesce(v_lng, tsh.joy_lng);
  if v_lat is null or v_lng is null then return jsonb_build_object('ok', false, 'code', 'JOY_KERAK'); end if;
  select max(yuk_t) into v_t from public.t2_yb_mashina where tashuvchi_id = tsh.id and holat = 'faol';
  return jsonb_build_object('ok', true, 'bolim', 'yaqin', 'yuklar', coalesce((
    select jsonb_agg(to_jsonb(z) order by z.joydan_km, z.id) from (
      select q.id, q.nom, q.yuk_turi, q.a_nom, q.b_nom, round(q.a_lat, 2) as a_lat, round(q.a_lng, 2) as a_lng, q.masofa_km, q.tonna, q.hajm_m3, q.sana_dan, q.sana_gacha,
        q.tolov_shakli, q.narx_rejim, q.mashina_sinf, q.narx_taklif_qqs_siz, q.qqs_foiz, q.holat, q.km as joydan_km
      from (select y.*, public._t2_yb_masofa_km(v_lat, v_lng, y.a_lat, y.a_lng) as km from public.t2_yb_yuk y
            where y.holat in ('elon', 'takliflar') and y.a_lat is not null and (y.sana_gacha is null or y.sana_gacha >= current_date)
              and (v_t is null or y.tonna is null or y.tonna <= v_t)) q
      where q.km <= v_rad order by q.km, q.id limit v_lim) z), '[]'::jsonb));
end $$;

-- 4. Sozlama saqlash (20270207000100)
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

do $grant$ declare f text; begin
  foreach f in array array['public._t2_yb_p2_yaqin_trg()', 'public.t2_yb_p2_qabul_v1(bigint,uuid,jsonb)', 'public.t2_yb_p1_yaqin_v1(bigint,jsonb)', 'public.t2_yb_p2_sozlama_saqla_v1(bigint,uuid,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;

-- 5. Yangi obyektlar
drop function if exists public.t2_yb_p3_manzil_ol_v1(bigint, bigint, jsonb);
drop function if exists public.t2_yb_p3_manzil_saqla_v1(bigint, bigint, uuid, jsonb);
drop function if exists public._t2_yb_p3_havola_obyekt(bigint, jsonb);
drop function if exists public.t2_yb_p3_navbat_muddat_v1();
drop function if exists public.t2_yb_p3_navbat_ol_v1(bigint, bigint, bigint);
drop function if exists public.t2_yb_p3_menga_taklif_v1(bigint);
drop function if exists public.t2_yb_p3_navbat_javob_v1(bigint, uuid, jsonb);
drop function if exists public._t2_yb_p3_navbat_qur(public.t2_yb_yuk);
drop function if exists public._t2_yb_p3_navbat_sur(bigint);
drop function if exists public._t2_yb_p3_navbat_keyingi(bigint);
drop function if exists public._t2_yb_p3_hammaga(public.t2_yb_yuk, bigint[], uuid);
drop function if exists public._t2_yb_p3_nomzodlar(public.t2_yb_yuk, integer, bigint[]);
drop function if exists public._t2_yb_p3_navbat_soniya();
drop function if exists public._t2_yb_p3_joy_yangi(timestamptz);
drop table if exists public.t2_yb_navbat_taklif;
drop table if exists public.t2_yb_navbat;
drop table if exists public.t2_yb_manzil;
delete from public.t2_yb_sozlama where kalit in ('moslash_usuli', 'navbat_taklif_soniya', 'navbat_max_haydovchi', 'joy_yangi_daqiqa', 'bekor_tolov_qoida');
