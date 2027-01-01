-- 20270303212000 - Kirim egasi: buyurtmachi bergan (davalcheskiy) material belgisi.
-- QO'LLANMAGAN: egasi tasdig'i kerak. 20270303160000 (M-29 manbalari) dan keyin; boshqa ochiq migratsiyaga bog'liq emas.
-- NEGA: ombor kirimida material kimniki ekani yozilmas edi. M-29 uni pudratchiniki deb ko'rsatar, davalcheskiy akt va hisobotida esa
--   foydalanuvchi materialni qo'lda belgilar, belgi faqat o'sha brauzerda qolar edi.
-- NIMA: 1) t2_ombor_kirim_egasi - belgi daftari. Faqat qo'shiladi: oxirgi yozuv kuchda, tarix o'chmaydi. t2_sklad_harakat o'zgarmaydi
--          (u faqat qo'shiladigan daftar, kirim yozadigan funksiyalarning hech biri qayta yozilmaydi).
--       2) _t2_ombor_kirim_egasi_faol_v1 - obyektga buyurtmachi bergan KUCHDAGI kirimlar (bitta manba). Tuzatilgan kirimda belgi yangi yozuvga
--          o'tadi; bekor qilingan kirim sanalmaydi.
--       3) t2_ombor_kirim_egasi_yoz_v1 - mavjud kirimlarni belgilash yoki belgini olish.
--       4) t2_ombor_prixod_buyurtmachi_v1 - yangi kirim va belgi BITTA tranzaksiyada (mavjud t2_ombor_prixod_v1 ustida, narxsiz).
--       5) t2_ombor_kirim_egasi_royxat_v1 - faqat o'qish: belgilangan, yo'qolgan va belgilash mumkin bo'lgan kirimlar.
-- QOIDA: kirim o'zi kelgan joyida belgilanadi. Markazda belgilangan material obyektga berilganda ikkinchi marta belgilanmaydi (ikki marta sanalmasin).
--   Xarid qilingan kirim (zayavka yoki qarz bog'langan) buyurtmachiniki bo'la olmaydi.
-- PUL: hech bir summa, tannarx, qarz yoki F-2 o'zgarmaydi. F-2 dan ayirish qoidasi egasining qarorini kutadi.
-- RUXSAT: yozish - warehouse.write yoki project.write (document.write yetmaydi: u laborant va ekspertda ham bor); o'qish - M-29 dagidek
--   warehouse.read|write yoki fakt.read. Ikkalasida a'zolik va obyekt doirasi. Faqat service_role.
begin;
set local lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public.t2_ombor_prixod_v1(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,uuid)') is null
     or to_regprocedure('public.t2_ombor_kirish_v1(bigint,bigint,bigint,boolean)') is null
     or to_regprocedure('public._t2_obyekt_doira_ok(bigint,bigint,bigint)') is null
     or to_regprocedure('public.t2_resurs_nom_kalit(text)') is null or to_regprocedure('public.t2_resurs_birlik_kalit(text)') is null
     or to_regclass('public.t2_zayavka_xarid') is null or to_regclass('public.t2_qarz_asos') is null then
    raise exception '20270303212000: avval 20270101000000 (ombor), 20261118000000 (qarz asosi) va 20270212009300 (xarid) qo''llanishi kerak';
  end if;
end $$;

create table if not exists public.t2_ombor_kirim_egasi (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  harakat_id bigint not null references public.t2_sklad_harakat(id) on delete cascade,
  egasi text not null check (egasi in ('buyurtmachi', 'pudratchi')),
  izoh text check (izoh is null or length(izoh) <= 500),
  operation_id uuid not null,
  actor_id bigint not null references public.t2_foydalanuvchi(id) on delete restrict,
  yaratildi timestamptz not null default now(),
  unique (kompaniya_id, operation_id, harakat_id)
);
create index if not exists t2_ombor_kirim_egasi_harakat_idx on public.t2_ombor_kirim_egasi (kompaniya_id, harakat_id, id desc);
create index if not exists t2_ombor_kirim_egasi_obyekt_idx on public.t2_ombor_kirim_egasi (kompaniya_id, obyekt_id);
alter table public.t2_ombor_kirim_egasi enable row level security;
revoke all on table public.t2_ombor_kirim_egasi from public, anon, authenticated, service_role;
comment on table public.t2_ombor_kirim_egasi is 'Ombor kirimi kimniki: buyurtmachi bergan (davalcheskiy) yoki pudratchiniki. Faqat qo''shiladi, oxirgi yozuv kuchda.';

-- Bekor qilingan kirimlar: teskari yozuvi bor (_t2_pul_kirim_v1 dagi qoida bilan bir xil). Bir o'qishda to'plam bo'lib olinadi - ro'yxatda har kirimga alohida qidirilmaydi.
create or replace function public._t2_ombor_kirim_bekor_v1(p_kompaniya_id bigint)
returns table(id bigint) language sql stable security definer set search_path = public, pg_temp as $$
  select distinct coalesce(s.c11_storno_of_id, s.c11_juft_id) from public.t2_sklad_harakat s
   where s.kompaniya_id = p_kompaniya_id and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and coalesce(s.holat, 'faol') = 'faol' and coalesce(s.c11_storno_of_id, s.c11_juft_id) is not null
$$;
revoke all on function public._t2_ombor_kirim_bekor_v1(bigint) from public, anon, authenticated, service_role;

create or replace function public._t2_ombor_kirim_tirik_v1(p_kompaniya_id bigint, p_harakat_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_sklad_harakat h where h.id = p_harakat_id and h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod'
                    and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0 and coalesce(h.manba, '') not in ('ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1', 'c11_warehouse_storno_v1'))
     and not exists (select 1 from public._t2_ombor_kirim_bekor_v1(p_kompaniya_id) b where b.id = p_harakat_id)
$$;
revoke all on function public._t2_ombor_kirim_tirik_v1(bigint, bigint) from public, anon, authenticated, service_role;

-- Obyekt bo'yicha kuchdagi belgilar. harakat_id null - belgilangan kirim bekor qilingan va o'rniga yangisi yozilmagan.
create or replace function public._t2_ombor_kirim_egasi_faol_v1(p_kompaniya_id bigint, p_obyekt_id bigint)
returns table(belgi_id bigint, asl_id bigint, harakat_id bigint, joy text)
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive oxirgi as materialized (
    select distinct on (e.harakat_id) e.* from public.t2_ombor_kirim_egasi e where e.kompaniya_id = p_kompaniya_id order by e.harakat_id, e.id desc
  ), avlod(belgi_id, asl_id, id) as (
    select o.id, o.harakat_id, o.harakat_id from oxirgi o where o.obyekt_id = p_obyekt_id and o.egasi = 'buyurtmachi'
    union
    -- Tuzatilgan kirim: yangi yozuv eskisiga c11_juft_id bilan bog'langan. O'z belgisi bo'lsa o'sha ustun.
    select a.belgi_id, a.asl_id, n.id from avlod a
      join public.t2_sklad_harakat n on n.kompaniya_id = p_kompaniya_id and n.c11_juft_id = a.id and n.operatsiya = 'prixod' and n.manba = 'ombor_prixod_v1'
     where not exists (select 1 from oxirgi o where o.harakat_id = n.id)
  ), bekor as materialized (select b.id from public._t2_ombor_kirim_bekor_v1(p_kompaniya_id) b),
  tirik as (select a.* from avlod a join public.t2_sklad_harakat x on x.id = a.id where coalesce(x.holat, 'faol') = 'faol' and x.obyomi > 0 and not exists (select 1 from bekor b where b.id = a.id))
  select t.belgi_id, t.asl_id, t.id, case when h.obyekt_id is null then 'markaz' when h.manba = 'c11_berdim_obyekt_v1' then 'berilgan' else 'obyekt' end
    from tirik t join public.t2_sklad_harakat h on h.id = t.id
  union all
  select o.id, o.harakat_id, null, null from oxirgi o
   where o.obyekt_id = p_obyekt_id and o.egasi = 'buyurtmachi' and not exists (select 1 from tirik t where t.belgi_id = o.id)
$$;
revoke all on function public._t2_ombor_kirim_egasi_faol_v1(bigint, bigint) from public, anon, authenticated, service_role;

create or replace function public.t2_ombor_kirim_egasi_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_harakat_ids bigint[], p_egasi text, p_izoh text, p_operation_id uuid
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ids bigint[]; v_id bigint; h public.t2_sklad_harakat; e public.t2_ombor_kirim_egasi; v_joy text; v_soni integer := 0; v_narxli integer := 0; v_k text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.write')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if p_operation_id is null or p_egasi is null or p_egasi not in ('buyurtmachi', 'pudratchi') or length(coalesce(p_izoh, '')) > 500 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  select array_agg(distinct x order by x) into v_ids from unnest(p_harakat_ids) x where x is not null;
  if v_ids is null or cardinality(v_ids) > 200 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id)
     or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  -- Bitta kompaniyaning belgilari ketma-ket yoziladi: markaz va obyektda bir vaqtda belgilab, ikki marta sanab bo'lmaydi.
  perform pg_advisory_xact_lock(hashtextextended('ombor-kirim-egasi:' || p_kompaniya_id, 0));
  if exists (select 1 from public.t2_ombor_kirim_egasi x where x.kompaniya_id = p_kompaniya_id and x.operation_id = p_operation_id) then
    if (select array_agg(x.harakat_id order by x.harakat_id) from public.t2_ombor_kirim_egasi x where x.kompaniya_id = p_kompaniya_id and x.operation_id = p_operation_id
          and x.obyekt_id = p_obyekt_id and x.egasi = p_egasi and x.actor_id = p_actor_id) <@ v_ids then
      return jsonb_build_object('ok', true, 'takror', true); end if;
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT');
  end if;
  foreach v_id in array v_ids loop
    select * into h from public.t2_sklad_harakat x where x.id = v_id and x.kompaniya_id = p_kompaniya_id and x.operatsiya = 'prixod';
    if not found or (h.obyekt_id is not null and h.obyekt_id <> p_obyekt_id) then raise exception 'KIRIM_TOPILMADI' using errcode = 'P0001', detail = v_id::text; end if;
    if h.obyekt_id is null then
      v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, h.c11_sklad_id, false);
      if v_k <> 'OK' then raise exception 'KIRIM_TOPILMADI' using errcode = 'P0001', detail = v_id::text; end if;
    end if;
    select * into e from public.t2_ombor_kirim_egasi x where x.kompaniya_id = p_kompaniya_id and x.harakat_id = v_id order by x.id desc limit 1;
    if e.id is not null and e.egasi = 'buyurtmachi' and e.obyekt_id <> p_obyekt_id then raise exception 'BOSHQA_OBYEKT' using errcode = 'P0001', detail = v_id::text; end if;
    if p_egasi = 'buyurtmachi' then
      if not public._t2_ombor_kirim_tirik_v1(p_kompaniya_id, v_id) then raise exception 'KIRIM_BEKOR' using errcode = 'P0001', detail = v_id::text; end if;
      if h.buyurtma_id is not null or h.c11_taminot_id is not null or exists (select 1 from public.t2_zayavka_xarid z where z.sklad_harakat_id = v_id and z.holat <> 'bekor')
         or exists (select 1 from public.t2_qarz_asos q where q.sklad_harakat_id = v_id and q.holat = 'faol') then raise exception 'XARID_KIRIMI' using errcode = 'P0001', detail = v_id::text; end if;
      v_joy := case when h.obyekt_id is null then 'markaz' when h.manba = 'c11_berdim_obyekt_v1' then 'berilgan' else 'obyekt' end;
      if v_joy <> 'obyekt' and exists (
        select 1 from public._t2_ombor_kirim_egasi_faol_v1(p_kompaniya_id, p_obyekt_id) f join public.t2_sklad_harakat x on x.id = f.harakat_id
         where f.joy = case v_joy when 'markaz' then 'berilgan' else 'markaz' end
           and public.t2_resurs_nom_kalit(x.nomi) = public.t2_resurs_nom_kalit(h.nomi)) then
        raise exception 'IKKI_JOYDA' using errcode = 'P0001', detail = v_id::text; end if;
      if h.narx is not null then v_narxli := v_narxli + 1; end if;
    elsif e.id is null then continue; -- belgisi yo'q: olinadigan narsa ham yo'q
    end if;
    if e.id is not null and e.egasi = p_egasi then continue; end if;
    insert into public.t2_ombor_kirim_egasi (kompaniya_id, obyekt_id, harakat_id, egasi, izoh, operation_id, actor_id)
      values (p_kompaniya_id, p_obyekt_id, v_id, p_egasi, nullif(btrim(coalesce(p_izoh, '')), ''), p_operation_id, p_actor_id);
    v_soni := v_soni + 1;
  end loop;
  if v_soni > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, case p_egasi when 'buyurtmachi' then 'kirim_egasi_buyurtmachi' else 'kirim_egasi_olindi' end, 'sklad', p_obyekt_id,
      left(format('soni=%s; harakatlar=%s; operation_id=%s', v_soni, array_to_string(v_ids, ','), p_operation_id), 500), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'takror', false, 'soni', v_soni, 'narxli', v_narxli);
exception when sqlstate 'P0001' then
  declare v_d text; begin get stacked diagnostics v_d = pg_exception_detail; return jsonb_build_object('ok', false, 'code', sqlerrm, 'harakat_id', nullif(v_d, '')::bigint); end;
end $$;
revoke all on function public.t2_ombor_kirim_egasi_yoz_v1(bigint, bigint, bigint, bigint[], text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_ombor_kirim_egasi_yoz_v1(bigint, bigint, bigint, bigint[], text, text, uuid) to service_role;

create or replace function public.t2_ombor_prixod_buyurtmachi_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text, p_miqdor numeric, p_sana date,
  p_postavshik text, p_tur text, p_izoh text, p_sf text, p_operation_id uuid, p_egasi_obyekt_id bigint
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; e jsonb;
begin
  v := public.t2_ombor_prixod_v1(p_actor_id, p_kompaniya_id, p_sklad_id, p_nomi, p_birligi, p_miqdor, p_sana, p_postavshik, p_tur, p_izoh, p_sf, p_operation_id);
  if coalesce(v->>'ok', 'false') <> 'true' then return v; end if;
  e := public.t2_ombor_kirim_egasi_yoz_v1(p_actor_id, p_kompaniya_id, p_egasi_obyekt_id, array[(v->>'harakat_id')::bigint], 'buyurtmachi', null, p_operation_id);
  if coalesce(e->>'ok', 'false') <> 'true' then raise exception '%', coalesce(e->>'code', 'INVALID_INPUT') using errcode = 'P0001'; end if; -- kirim ham qaytadi
  return v || jsonb_build_object('egasi', 'buyurtmachi', 'egasi_obyekt_id', p_egasi_obyekt_id);
exception when sqlstate 'P0001' then return jsonb_build_object('ok', false, 'code', sqlerrm);
end $$;
revoke all on function public.t2_ombor_prixod_buyurtmachi_v1(bigint, bigint, bigint, text, text, numeric, date, text, text, text, text, uuid, bigint) from public, anon, authenticated;
grant execute on function public.t2_ombor_prixod_buyurtmachi_v1(bigint, bigint, bigint, text, text, numeric, date, text, text, text, text, uuid, bigint) to service_role;

-- p_qidir: bo'sh - faqat obyektning o'z kirimlari; berilsa - markaziy ombor kirimlari ham nomi bo'yicha qidiriladi.
create or replace function public.t2_ombor_kirim_egasi_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qidir text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_q text := nullif(btrim(coalesce(p_qidir, '')), ''); v_markaz boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read')
          or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id)
     or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if length(coalesce(v_q, '')) > 100 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  -- Markaziy ombor ro'yxati: uni o'zi ko'ra oladigan odamga (omborning o'z o'qish qoidasi).
  v_markaz := v_q is not null and length(v_q) >= 2 and (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read')
    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read'));
  with faol as materialized (select * from public._t2_ombor_kirim_egasi_faol_v1(p_kompaniya_id, p_obyekt_id)),
  bekor as materialized (select b.id from public._t2_ombor_kirim_bekor_v1(p_kompaniya_id) b),
  -- Markazda shu nomli boshqa (belgisiz) kirim ham bo'lsa, obyektga berilgani kimniki ekani yozilmagan: aralash.
  markaz_boshqa as materialized (
    select distinct public.t2_resurs_nom_kalit(h.nomi) as k from public.t2_sklad_harakat h
     where exists (select 1 from faol f where f.joy = 'markaz') and h.kompaniya_id = p_kompaniya_id and h.obyekt_id is null and h.c11_sklad_id is not null and h.operatsiya = 'prixod'
       and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0 and coalesce(h.manba, '') not in ('ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1', 'c11_warehouse_storno_v1')
       and not exists (select 1 from bekor b where b.id = h.id) and not exists (select 1 from faol f where f.harakat_id = h.id)
  ),
  nomzod as (
    select h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.postavshik, case when h.obyekt_id is null then 'markaz' when h.manba = 'c11_berdim_obyekt_v1' then 'berilgan' else 'obyekt' end as joy
      from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0
       and (h.obyekt_id = p_obyekt_id or (v_markaz and h.obyekt_id is null and h.c11_sklad_id is not null))
       and (v_q is null or position(lower(v_q) in lower(h.nomi)) > 0)
       and coalesce(h.manba, '') not in ('ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1', 'c11_warehouse_storno_v1') and not exists (select 1 from bekor b where b.id = h.id)
       and not exists (select 1 from faol f where f.harakat_id = h.id)
       and not exists (select 1 from public.t2_zayavka_xarid z where z.sklad_harakat_id = h.id and z.holat <> 'bekor') and not exists (select 1 from public.t2_qarz_asos q where q.sklad_harakat_id = h.id and q.holat = 'faol')
       and h.buyurtma_id is null and h.c11_taminot_id is null
     order by h.sana desc, h.id desc limit 400
  ), tanlov as (
    select n.* from nomzod n where not exists (select 1 from public.t2_ombor_kirim_egasi b where b.kompaniya_id = p_kompaniya_id and b.harakat_id = n.id and b.egasi = 'buyurtmachi' and b.obyekt_id <> p_obyekt_id
                         and not exists (select 1 from public.t2_ombor_kirim_egasi k where k.kompaniya_id = p_kompaniya_id and k.harakat_id = n.id and k.id > b.id))
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'belgilangan', coalesce((select jsonb_agg(jsonb_build_object('harakat_id', h.id, 'sana', h.sana, 'nomi', h.nomi, 'birligi', h.birligi, 'miqdor', h.obyomi, 'joy', f.joy,
        'narxli', h.narx is not null, 'aralash', f.joy = 'markaz' and public.t2_resurs_nom_kalit(h.nomi) in (select x.k from markaz_boshqa x), 'tuzatilgan', f.asl_id <> f.harakat_id, 'kim', u.ism, 'vaqt', b.yaratildi) order by h.sana, h.id)
      from faol f join public.t2_sklad_harakat h on h.id = f.harakat_id join public.t2_ombor_kirim_egasi b on b.id = f.belgi_id left join public.t2_foydalanuvchi u on u.id = b.actor_id), '[]'::jsonb),
    'bekor', coalesce((select jsonb_agg(jsonb_build_object('harakat_id', h.id, 'sana', h.sana, 'nomi', h.nomi, 'birligi', h.birligi, 'miqdor', h.obyomi) order by h.sana, h.id)
      from faol f join public.t2_sklad_harakat h on h.id = f.asl_id where f.harakat_id is null), '[]'::jsonb),
    'tanlov', coalesce((select jsonb_agg(jsonb_build_object('harakat_id', t.id, 'sana', t.sana, 'nomi', t.nomi, 'birligi', t.birligi, 'miqdor', t.obyomi, 'joy', t.joy, 'postavshik', t.postavshik)
        order by t.sana desc, t.id desc) from tanlov t), '[]'::jsonb),
    'tanlov_kesildi', (select count(*) >= 400 from nomzod),
    'yozadi', public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.write')) into v;
  return v;
end $$;
revoke all on function public.t2_ombor_kirim_egasi_royxat_v1(bigint, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.t2_ombor_kirim_egasi_royxat_v1(bigint, bigint, bigint, text) to service_role;
commit;
