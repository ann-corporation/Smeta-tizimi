-- Qaytarish: 20270303130000_t2_yuk_kartali_haydovchi_v1. Reyslar, haydovchi kartochkalari va hodisa jurnali qoladi; reysdagi kartochka bog'i yo'qoladi
-- (reys yana «haydovchi tayinlanmagan» ko'rinadi, qadamlarni dispetcher mavjud yo'l bilan davom ettiradi).
begin;
drop trigger if exists t2_yb_karta_surat on public.t2_yb_haydovchi;
drop function if exists public._t2_yb_karta_surat_trg();
drop trigger if exists t2_yb_profil_qoriq_ins on public.t2_yb_tashuvchi;
drop trigger if exists t2_yb_profil_qoriq_upd on public.t2_yb_tashuvchi;
drop function if exists public._t2_yb_profil_qoriq_trg();
-- Joyida yamalgan funksiyalar: teskari almashtirish (topshirilgan profil egasi o'zgarmaydi, chunki eski egasi firmada emas).
create or replace function pg_temp.yb_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid := to_regprocedure(p_fn); d text; i integer;
begin
  if v_fn is null then raise exception 'YB_YAMA_DRIFT: % topilmadi', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and (position(p_juft[i][1] in p_juft[i][2]) > 0 or position(p_juft[i][1] in d) = 0) then continue; end if; -- allaqachon shu holatda
    if length(d) - length(replace(d, p_juft[i][1], '')) <> length(p_juft[i][1]) then
      raise exception 'YB_YAMA_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120); end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;
select pg_temp.yb_yama('public.t2_yb_tashuvchi_ol_v1(bigint,text,jsonb)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
    if tsh.id is null then return jsonb_build_object('ok', true, 'bolim', 'profil'$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
    if not found then return jsonb_build_object('ok', true, 'bolim', 'profil'$n$],
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
    if tsh.id is null then return jsonb_build_object('ok', true, 'bolim', 'meniki'$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
    if not found then return jsonb_build_object('ok', true, 'bolim', 'meniki'$n$]]);
select pg_temp.yb_yama('public.t2_yb_p1_reys_v1(bigint)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null then$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p3_menga_taklif_v1(bigint)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null then$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_takliflarim_v1(bigint)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null then$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_baho_ol_v1(bigint)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;$n$]]);
select pg_temp.yb_yama('public.t2_yb_p1_yaqin_v1(bigint,jsonb)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$n$]]);
select pg_temp.yb_yama('public.t2_yb_narx_belgi_v1(bigint,jsonb)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_yuk_egalari_v1(bigint,jsonb)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)', array[
  array[$e$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$e$, $n$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p2_qabul_v1(bigint,uuid,jsonb)', array[
  array[$e$v_tid := (public._t2_yb_tashuvchi_ozim(p_actor_id)).id;$e$, $n$select id into v_tid from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;$n$]]);
select pg_temp.yb_yama('public.t2_yb_tashuvchi_saqla_v1(bigint,uuid,jsonb)', array[
  array[$e$  -- Eski firmasidan ketgan odam yakka profil yoki boshqa firmada profil ochyapti: eski firma profili eski firmada qoladi.
  perform public._t2_yb_profil_topshir(t.id, null) from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor_id and t.tur = 'firma' and t.kompaniya_id is distinct from v_kid;
  -- Firma profili allaqachon bor: shu firmaning dispetcheri unga mashina qo'shadi (nomi, telefoni o'zgarmaydi); profilni ochgan odam ketgan bo'lsa profil shu dispetcherga o'tadi.
  if v_kid is not null then
    select * into tsh from public.t2_yb_tashuvchi where kompaniya_id = v_kid and tur = 'firma' order by (foydalanuvchi_id = p_actor_id) desc nulls last, id limit 1 for update;
  end if;
  if tsh.id is not null and tsh.foydalanuvchi_id is distinct from p_actor_id then
    perform public._t2_yb_profil_topshir(tsh.id, p_actor_id);
  else
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id for update;
  if not found then
    insert$e$, $n$  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id for update;
  if not found then
    insert$n$],
  array[$e$      versiya = versiya + 1 where id = tsh.id returning * into tsh;
  end if;
  end if;
$e$, $n$      versiya = versiya + 1 where id = tsh.id returning * into tsh;
  end if;
$n$]]);
do $b$ begin if to_regprocedure('public.t2_lg_bekat_ol_v1(bigint,jsonb)') is not null then -- logistika markazi (20270219160000) qo'llanmagan bazada yo'q
  perform pg_temp.yb_yama('public.t2_lg_bekat_ol_v1(bigint,jsonb)', array[array[$e$v_tsh := (public._t2_yb_tashuvchi_ozim(p_actor_id)).id is not null$e$, $n$v_tsh := exists (select 1 from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor_id)$n$]]); end if; end $b$;
drop function if exists public._t2_yb_tashuvchi_ozim(bigint);
drop trigger if exists t2_yb_azolik_upd on public.t2_azolik;
drop trigger if exists t2_yb_azolik_del on public.t2_azolik;
drop function if exists public._t2_yb_azolik_trg();
drop function if exists public._t2_yb_profil_topshir(bigint, bigint);
alter table public.t2_yb_tashuvchi drop constraint if exists t2_yb_tashuvchi_yakka_egasi_ck;
-- Egasiz qolgan firma profili bo'lsa NOT NULL qaytarilmaydi: parkni o'chirmaymiz, birovga ham yozmaymiz.
do $n$ begin if exists (select 1 from public.t2_yb_tashuvchi where foydalanuvchi_id is null) then raise notice 't2_yb_tashuvchi: egasiz firma profili bor, foydalanuvchi_id NULL ruxsatli qoldi';
  else alter table public.t2_yb_tashuvchi alter column foydalanuvchi_id set not null; end if; end $n$;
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
