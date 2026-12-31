-- 20270303210980 — OYNA OBYEKT FAYLLARI v1: subpudratchi prorabi kelishilgan narxni tayyor fayldan ham ko'rmaydi (egasi qarori 2026-12-31: «prorab hajmni ko'radi, narxni emas»).
-- Asos: 20270303210600 (tur ruxsatlari) va 20270303210900 (fayl yo'llari). Yangi tekshiruv YO'Q: o'sha ro'yxat, faqat obyektga qarab toraytiriladi.
--
-- NEGA: prorabda f2.read, narx.read va smeta.read bor, shuning uchun u hamma obyektning F-2 si, smetasi va M-29 ini ochadi. Kelishuvdan tug'ilgan (oyna, t2_sub_qamrov.oyna_obyekt_id)
--   obyektda esa bu narx = bosh pudratchi bilan kelishilgan narx. Ekran va jadvalda u #1351 da yopilgan, imzolangan F-2 fayli ochiq qolgan edi.
-- ENDI: oyna obyekti bor kompaniyaning financial.read siz prorabida yopiq turlar ro'yxatiga belgi qo'shiladi: 'oyna:<obyekt>' va 'narx:<tur>' (narx ruxsatlarisiz qanday bo'lishi).
--   Hujjat shu obyektniki, begona kompaniyaniki yoki obyekti noma'lum bo'lsa 'narx:' ro'yxati ishlaydi; o'z obyektida hech narsa o'zgarmaydi.
--   Obyekti yozilmagan pulli tur (masalan bosh pudratchi bilan shartnoma) ham yopiq. AOSR, chizma, foto, jurnal, qo'lda qo'yilgan (tursiz) fayl avvalgidek ochiq.
--   Rahbar financial.read bersa cheklov yo'q (baza va shlyuzdagi qoida bilan bir xil: _t2_sub_pul_korinadi_v1, _shared/oyna-narx.ts).
-- YAMALGAN (langar aynan 1 marta): _t2_hm_ozi_yopiq_v1, _t2_hm_kalit_yopiq_v1, _t2_hujjat_yopiq_v1, _t2_hm_fayl_yopiq_v1, _t2_hm_yopiq_v1, _t2_hm_daraja_v1, _t2_hujjat_azo_ochiq_v1, _t2_hm_taqdim_yopiq_v1.
-- #1351 ga bog'liq emas (t2_sub_qamrov main da bor). Jadval/satr o'zgarmaydi. Prodga QO'LLANMAGAN. versiya: t2_qator o'qilmaydi.
begin;
set local lock_timeout = '3s';

create or replace function public._t2_hm_oyna_belgi_v1(p_actor bigint, p_kompaniya bigint) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_o text[]; v_r text[];
begin
  if not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya and a.foydalanuvchi_id = p_actor and a.holat = 'faol' and lower(a.rol) = 'prorab') then return '{}'::text[]; end if;
  select array_agg(distinct 'oyna:' || m.oyna_obyekt_id) into v_o from public.t2_sub_qamrov m where m.sub_kompaniya_id = p_kompaniya and m.oyna_obyekt_id is not null;
  if v_o is null then return '{}'::text[]; end if;
  v_r := public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya);
  if 'financial.read' = any (v_r) then return '{}'::text[]; end if;
  -- project.read shartnoma matnini ochadi, unda ham kelishilgan narx bor
  return v_o || array(select 'narx:' || x from unnest(public._t2_hm_maxfiy_turlar_v1(array(select r from unnest(v_r) r where r !~ '^(f2|narx|smeta)\.' and r <> 'project.read'))) x);
end $$;

-- Shu obyekt uchun kuchdagi ro'yxat. Belgi yo'q - o'zgarishsiz (boshqa hamma lavozim). Obyekt noma'lum (null) - yopiq tomonga.
create or replace function public._t2_hm_yopiq_obyekt_v1(p_yopiq text[], p_obyekt bigint) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select case when not exists (select 1 from unnest(p_yopiq) x where x like 'oyna:%') then p_yopiq
              when p_obyekt is null or ('oyna:' || p_obyekt) = any (p_yopiq) then array(select substr(x, 6) from unnest(p_yopiq) x where x like 'narx:%')
              else array(select x from unnest(p_yopiq) x where x !~ '^(oyna|narx):') end $$;

-- Disk faylining obyekti: registry, tizim kaliti (tur:obyekt:oy) yoki tizim papkasi (…/obyekt:N/…).
create or replace function public._t2_hm_fayl_obyekt_v1(p_fayl bigint) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive f as (select x.id, x.papka_id, x.hujjat_kalit from public.t2_hm_fayl x where x.id = p_fayl),
  z(id, ota_id, kalit) as (
    select p.id, p.ota_id, p.tizim_kalit from public.t2_fayl_papka p join f on p.id = f.papka_id
    union all select p.id, p.ota_id, p.tizim_kalit from public.t2_fayl_papka p join z on p.id = z.ota_id)
  select coalesce(
    (select max(d.obyekt_id) from public.t2_hm_versiya v join public.t2_document_registry d on d.id = v.registry_id where v.fayl_id = p_fayl),
    (select o.id from f join public.t2_obyekt o on o.id = substring(f.hujjat_kalit from '^[a-z0-9_]+:(\d{1,15}):(?:\d{4}-\d{2}|-)')::bigint),
    (select max(substring(z.kalit from '(?:^|/)obyekt:(\d{1,15})')::bigint) from z)) $$;

do $do$
declare r record; v_oid oid; d text; a text; b text; v_n integer;
begin
  for r in select * from (values
    ('_t2_hm_ozi_yopiq_v1', $y$where x <> all (array[$y$, $y$where regexp_replace(x, '^narx:', '') <> all (array[$y$),
    ('_t2_hm_kalit_yopiq_v1', $y$where public._t2_hm_tur_yopiq_v1(m[1], p_yopiq))$y$,
      $y$where public._t2_hm_tur_yopiq_v1(m[1], case when p_kalit ~ '(^|/)obyekt:\d{1,15}(/|$)' then public._t2_hm_yopiq_obyekt_v1(p_yopiq, substring(p_kalit from '(?:^|/)obyekt:(\d{1,15})')::bigint) else p_yopiq end))$y$),
    ('_t2_hujjat_yopiq_v1', $y$  if public._t2_hm_nom_tur_v1(p_nom) = any (p_yopiq) then return true; end if;$y$,
      $y$  p_yopiq := public._t2_hm_yopiq_obyekt_v1(p_yopiq, (select x.obyekt_id from public.t2_document_registry x where x.id = p_id));
  if public._t2_hm_nom_tur_v1(p_nom) = any (p_yopiq) then return true; end if;$y$),
    ('_t2_hm_fayl_yopiq_v1', $y$  if f.kompaniya_id is null then return false; end if;$y$,
      $y$  if f.kompaniya_id is null then return false; end if;
  if exists (select 1 from unnest(p_yopiq) x where x like 'oyna:%') then p_yopiq := public._t2_hm_yopiq_obyekt_v1(p_yopiq, public._t2_hm_fayl_obyekt_v1(p_fayl)); end if;$y$),
    ('_t2_hm_yopiq_v1', $y$  v := public._t2_hm_maxfiy_turlar_v1(public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya));$y$,
      $y$  v := public._t2_hm_maxfiy_turlar_v1(public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya)) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);$y$),
    ('_t2_hm_daraja_v1', $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r);$y$,
      $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);$y$),
    ('_t2_hujjat_azo_ochiq_v1', $y$select x.id, x.document_type, x.original_filename, x.actor_id into d$y$, $y$select x.id, x.document_type, x.original_filename, x.actor_id, x.kompaniya_id into d$y$),
    ('_t2_hujjat_azo_ochiq_v1', $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r);$y$,
      $y$v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);
  if d.kompaniya_id is distinct from p_kompaniya then v_yopiq := public._t2_hm_yopiq_obyekt_v1(v_yopiq, null); end if; -- hamkor yuborgan hujjat: narxi ham o'shaniki$y$),
    ('_t2_hm_taqdim_yopiq_v1', $y$  return public._t2_hm_maxfiy_turlar_v1(v_r);$y$,
      $y$  v_r := public._t2_hm_maxfiy_turlar_v1(v_r) || public._t2_hm_oyna_belgi_v1(p_actor, p_kompaniya);
  return case when p_kelgan then public._t2_hm_yopiq_obyekt_v1(v_r, null) else v_r end;$y$)
  ) t(f, a, b) loop
    select p.oid into strict v_oid from pg_proc p where p.proname = r.f and p.pronamespace = 'public'::regnamespace;
    d := replace(pg_get_functiondef(v_oid), E'\r', ''); a := replace(r.a, E'\r', ''); b := replace(r.b, E'\r', '');
    if position(b in d) > 0 then continue; end if; -- allaqachon
    v_n := (length(d) - length(replace(d, a, ''))) / length(a);
    if v_n <> 1 then raise exception 'OYNA_FAYL_DRIFT: % langar % marta', r.f, v_n; end if;
    execute replace(d, a, b);
  end loop;
end $do$;

revoke all on function public._t2_hm_oyna_belgi_v1(bigint, bigint), public._t2_hm_yopiq_obyekt_v1(text[], bigint), public._t2_hm_fayl_obyekt_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_hm_oyna_belgi_v1(bigint, bigint), public._t2_hm_yopiq_obyekt_v1(text[], bigint), public._t2_hm_fayl_obyekt_v1(bigint) to service_role;
commit;
