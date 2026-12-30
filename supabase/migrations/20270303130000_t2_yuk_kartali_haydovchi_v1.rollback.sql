-- Qaytarish: 20270303130000_t2_yuk_kartali_haydovchi_v1. Reyslar, haydovchi kartochkalari va hodisa jurnali qoladi; reysdagi kartochka bog'i yo'qoladi
-- (reys yana «haydovchi tayinlanmagan» ko'rinadi, qadamlarni dispetcher mavjud yo'l bilan davom ettiradi).
begin;
drop trigger if exists t2_yb_karta_surat on public.t2_yb_haydovchi;
drop function if exists public._t2_yb_karta_surat_trg();
drop trigger if exists t2_yb_profil_qoriq_ins on public.t2_yb_tashuvchi;
drop trigger if exists t2_yb_profil_qoriq_upd on public.t2_yb_tashuvchi;
drop function if exists public._t2_yb_profil_qoriq_trg();
-- Qayta yozilgan to'rt funksiyaning avvalgi matni (20261201000000, 20261216410000, 20270302190000).
create or replace function public._t2_yb_tashuvchi_ruxsat(p_t public.t2_yb_tashuvchi, p_actor bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_t.holat = 'faol' and (p_t.foydalanuvchi_id = p_actor
    or (p_t.kompaniya_id is not null and public.t2_permission_allowed_v2(p_t.kompaniya_id, p_actor, 'logistics.dispatch')))
$$;
create or replace function public._t2_yb_tashuvchi_tanla(p_actor bigint, p_data jsonb) returns public.t2_yb_tashuvchi
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_yb_tashuvchi; v_id bigint := public._t2_yb_son(p_data, 'tashuvchi_id')::bigint;
begin
  if v_id is null then
    select * into v from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor;
  else
    select * into v from public.t2_yb_tashuvchi where id = v_id;
  end if;
  if not found then raise exception 'YB_TASHUVCHI_YOQ' using errcode = 'P0002'; end if;
  if not public._t2_yb_tashuvchi_ruxsat(v, p_actor) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  return v;
end $$;
create or replace function public.t2_yb_p2_reys_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'bronlar', coalesce((select jsonb_agg(z order by z.id desc) from (
    select b.id, b.yuk_id, b.holat, b.qadam, b.narx_qqs_siz, y.nom as yuk, y.a_nom, y.b_nom, y.a_lat, y.a_lng, y.b_lat, y.b_lng, b.yetkazildi_vaqt, b.haydovchi_id,
      (select f.ism from public.t2_foydalanuvchi f where f.id = b.haydovchi_id) as haydovchi, y.buyurtma_id,
      public._t2_yb_p2_bron_ruxsat(b, p_actor_id) as mening,
      exists (select 1 from public.t2_yb_baho h where h.bron_id = b.id and h.kimdan_turi = 'tashuvchi') as baholangan
    from public.t2_yb_bron b join public.t2_yb_yuk y on y.id = b.yuk_id join public.t2_yb_tashuvchi t on t.id = b.tashuvchi_id
    where b.holat <> 'bekor' and (b.haydovchi_id = p_actor_id or t.foydalanuvchi_id = p_actor_id
      or (t.kompaniya_id is not null and public.t2_permission_allowed_v2(t.kompaniya_id, p_actor_id, 'logistics.dispatch')))
    order by b.id desc limit 50) z), '[]'::jsonb));
end $$;
create or replace function public.t2_yb_bosh_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v jsonb;
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  with band as (select b.mashina_id, b.haydovchi_id from public.t2_yb_bron b where b.tashuvchi_id = tsh.id and b.holat in ('bron', 'yolda')),
  m as (select x.id, x.davlat_raqami from public.t2_yb_mashina x where x.tashuvchi_id = tsh.id and x.holat = 'faol'),
  h as (select x.foydalanuvchi_id, coalesce(x.dam, false) as dam from public.t2_yb_haydovchi x where x.tashuvchi_id = tsh.id and x.holat = 'faol'),
  bm as (select m.id, m.davlat_raqami from m where not exists (select 1 from band where band.mashina_id = m.id))
  select jsonb_build_object('ok', true, 'tashuvchi_id', tsh.id,
    'jami_mashina', (select count(*) from m), 'bosh_mashina', (select count(*) from bm),
    'raqamlar', (select coalesce(jsonb_agg(z.davlat_raqami order by z.id), '[]'::jsonb) from (select * from bm order by id limit 5) z),
    'jami_haydovchi', (select count(*) from h),
    'bosh_haydovchi', (select count(*) from h where not h.dam and not exists (select 1 from band where band.haydovchi_id = h.foydalanuvchi_id)),
    'dam_haydovchi', (select count(*) from h where h.dam))
    into v;
  return v;
end $$;
drop trigger if exists t2_yb_karta_tozala on public.t2_yb_bron;
drop function if exists public._t2_yb_karta_trg();
drop function if exists public.t2_yb_karta_tayinla_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_karta_qadam_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_karta_reys_ol_v1(bigint, jsonb);
drop function if exists public.t2_yb_karta_haydovchi_ol_v1(bigint, bigint);
drop function if exists public.t2_yb_haqim_v1(bigint, jsonb);
drop index if exists public.t2_yb_bron_karta_idx;
drop index if exists public.t2_yb_bron_tashuvchi_idx;
alter table public.t2_yb_bron drop column if exists haydovchi_karta_id, drop column if exists karta_ism, drop column if exists karta_guvohnoma, drop column if exists karta_telefon;
notify pgrst, 'reload schema';
commit;
