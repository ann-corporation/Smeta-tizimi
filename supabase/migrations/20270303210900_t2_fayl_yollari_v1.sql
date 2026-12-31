-- 20270303210900 — FAYL YO'LLARI v1: fayl (yoki unga havola) beradigan HAR yo'l bitta tekshiruvdan o'tadi.
-- Asos: 20270303210600 (tur ruxsatlari). Tekshiruv topilmalari H1, H3, H5 (haqiqiy so'rov bilan takrorlangan).
--
-- NEGA: kanonik eshik (t2_document_canonical_get_v1) tur bo'yicha rad etardi, lekin /api/hujjat-ol keyin zaxira yo'llarni sinaydi va ular faqat A'ZOLIKNI so'rardi:
--   tasdiq zanjiri, xat, tomon taqdimi, murojaat, laboratoriya, chizma, QR nusxa, foto. Usta zanjirdagi F-2 ni ochardi. Disk taqdimlari ham shunday: ishchi buyurtmachiga ketgan F-2 ni olardi.
-- ENDI:
--   _t2_hujjat_azo_ochiq_v1 - yagona savol: «shu kompaniya a'zosi sifatida bu hujjatni ocha oladimi»: document.read VA turi yopiq emas (o'zi yuklagani o'ziga ochiq);
--     qaror chiqaradigan lavozim (_t2_tomon_rol_ok 'qaror': rahbariyat, buyurtmachi, inspektor) unga YUBORILGAN hujjatni turidan qat'i nazar ochadi: ko'rmasdan qaror bo'lmaydi.
--   Disk taqdimi: yuborgan tomonda faylning Diskdagi darajasi; kelgan taqdim - qaror lavozimi yoki f2.read / document.write (turi yopiq bo'lmasa). Ochiq fayli yo'q taqdim ro'yxatda ham chiqmaydi.
--   QR nusxa (t2_nashr_nusxa_v1): faqat o'zi yuklagan hujjatni, boshqanikini - document.write va o'zi ocha oladigan odam biriktiradi.
-- QAYTA YOZILGAN: t2_hm_taqdim_royxat_v1, t2_hm_taqdim_tafsilot_v1, t2_hm_taqdim_yuklab_v1 (to'liq, 20270113100000 dan); jonli ta'rifdan yamalgan (langar aynan 1 marta):
--   t2_tomon_hujjat_ol_v1, t2_hujjat_aylanish_hujjat_ol_v1, t2_chizma_fayl_ol_v1, t2_nashr_hujjat_ol_v1, t2_foto_dalil_hujjat_ol_v1, t2_nashr_nusxa_v1.
-- Yangi fayl yo'li qo'shilsa supabase/tests/fayl-yollari-pglite.mjs yiqiladi: yo'l ro'yxatga yozilib, shu tekshiruvdan o'tishi kerak.
-- Jadval/satr o'zgarmaydi. Prodga QO'LLANMAGAN. versiya: t2_qator o'qilmaydi.
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regprocedure('public._t2_hm_fayl_tursiz_v1(bigint)') is null then raise exception '20270303210900: avval 20270303210600 qo''llanishi kerak'; end if;
end $$;

-- ───────────── 1. Registry hujjati: shu kompaniya a'zosi sifatida ochiqmi ─────────────
create or replace function public._t2_hujjat_azo_ochiq_v1(p_actor bigint, p_kompaniya bigint, p_document bigint) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_r text[]; v_yopiq text[]; d record;
begin
  select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = p_kompaniya and a.foydalanuvchi_id = p_actor and a.holat = 'faol' order by a.id limit 1;
  if not found then return false; end if;
  v_r := public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya);
  if not ('document.read' = any (v_r)) then return false; end if;
  if public._t2_tomon_rol_ok(v_rol, 'qaror') then return true; end if;
  select x.id, x.document_type, x.original_filename, x.actor_id into d from public.t2_document_registry x where x.id = p_document;
  if not found then return false; end if;
  v_yopiq := public._t2_hm_maxfiy_turlar_v1(v_r);
  if d.actor_id = p_actor then v_yopiq := public._t2_hm_ozi_yopiq_v1(v_yopiq); end if;
  return not public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, v_yopiq);
end $$;

-- Hujjat egasiga aloqador (egasining o'zi, faol aloqadagi yoki vakil) kompaniyalaridan birida ochiqmi: odam bir necha kompaniyada ishlasa, begona kompaniyasidagi lavozimi hisobga olinmaydi.
create or replace function public._t2_hujjat_tomon_ochiq_v1(p_actor bigint, p_egasi bigint, p_document bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor and z.holat = 'faol'
    and (z.kompaniya_id = p_egasi
         or exists (select 1 from public.t2_tomon_aloqa a where a.holat = 'faol'
              and ((a.taklif_kompaniya_id = z.kompaniya_id and a.qabul_kompaniya_id = p_egasi) or (a.qabul_kompaniya_id = z.kompaniya_id and a.taklif_kompaniya_id = p_egasi)))
         or exists (select 1 from public.t2_tomon_vakolat v where v.holat = 'faol' and v.vakil_kompaniya_id = z.kompaniya_id))
    and public._t2_hujjat_azo_ochiq_v1(p_actor, z.kompaniya_id, p_document)) $$;

-- ───────────── 2. Disk taqdimi ─────────────
-- Shu tomondagi odamdan yashiriladigan turlar; null - a'zo emas yoki document.read yo'q. Kelgan taqdimda qaror lavozimiga hammasi ochiq.
create or replace function public._t2_hm_taqdim_yopiq_v1(p_actor bigint, p_kompaniya bigint, p_kelgan boolean) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text := public._t2_hm_taqdim_rol_v1(p_actor, p_kompaniya, 'korish'); v_r text[];
begin
  if v_rol is null then return null; end if;
  v_r := public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya);
  if not ('document.read' = any (v_r)) then return null; end if;
  if p_kelgan and public._t2_tomon_rol_ok(v_rol, 'qaror') then return '{}'::text[]; end if;
  return public._t2_hm_maxfiy_turlar_v1(v_r);
end $$;

create or replace function public._t2_hm_taqdim_fayl_ochiq_v1(p_actor bigint, p_fayl bigint, p_nom text, p_yopiq text[], p_kelgan boolean) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_bor boolean;
begin
  if p_yopiq is null then return false; end if;
  if cardinality(p_yopiq) = 0 then return true; end if;
  v_bor := exists (select 1 from public.t2_hm_fayl f where f.id = p_fayl);
  if v_bor and not p_kelgan then return public._t2_hm_fayl_daraja_v1(p_actor, p_fayl) >= 1; end if;
  -- Kelgan taqdim yoki Diskdan butunlay o'chirilgan fayl: turi yozilmagan hujjat qoidasi, tizim nomi, keyin faylning o'z turi
  if public._t2_hm_tur_yopiq_v1('hujjat', p_yopiq) or public._t2_hm_nom_tur_v1(p_nom) = any (p_yopiq) then return false; end if;
  return not v_bor or not public._t2_hm_fayl_yopiq_v1(p_fayl, p_yopiq, false);
end $$;

create or replace function public.t2_hm_taqdim_royxat_v1(p_actor bigint, p_kompaniya bigint, p_yonalish text default 'kelgan')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kelgan boolean := coalesce(p_yonalish, 'kelgan') <> 'yuborilgan'; v_yopiq text[] := public._t2_hm_taqdim_yopiq_v1(p_actor, p_kompaniya, coalesce(p_yonalish, 'kelgan') <> 'yuborilgan');
begin
  -- a'zo emas yoki document.read yo'q
  if v_yopiq is null then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  return jsonb_build_object('ok', true, 'yonalish', case when v_kelgan then 'kelgan' else 'yuborilgan' end, 'royxat', coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'nom', t.nom, 'nishon_turi', t.nishon_turi, 'fayl_soni', t.fayl_soni, 'jami_bayt', t.jami_bayt, 'izoh', t.izoh,
        'holat', t.holat, 'vaqt', t.taqdim_vaqti, 'kompaniya', q.nom, 'kim', u.ism, 'qaytarildi', t.qaytarildi, 'sabab', t.qaytarish_sababi) order by t.id desc)
      from (select * from public.t2_hm_taqdim x
             where ((v_kelgan and x.qabul_kompaniya_id = p_kompaniya) or (not v_kelgan and x.yuboruvchi_kompaniya_id = p_kompaniya))
               -- ichida shu odamga ochiq bitta ham fayl bo'lmasa, nomi ham chiqmaydi
               and (cardinality(v_yopiq) = 0 or exists (select 1 from public.t2_hm_taqdim_el e where e.taqdim_id = x.id
                     and public._t2_hm_taqdim_fayl_ochiq_v1(p_actor, e.fayl_id, e.nom, v_yopiq, v_kelgan)))
             order by x.id desc limit 100) t
      join public.t2_kompaniya q on q.id = case when v_kelgan then t.yuboruvchi_kompaniya_id else t.qabul_kompaniya_id end
      left join public.t2_foydalanuvchi u on u.id = t.taqdim_actor_id), '[]'::jsonb));
end $$;

create or replace function public.t2_hm_taqdim_tafsilot_v1(p_actor bigint, p_taqdim_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_hm_taqdim%rowtype; v_oluvchi boolean; v_yopiq text[];
begin
  select * into t from public.t2_hm_taqdim where id = p_taqdim_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  v_yopiq := public._t2_hm_taqdim_yopiq_v1(p_actor, t.yuboruvchi_kompaniya_id, false); v_oluvchi := false;
  if v_yopiq is null then v_yopiq := public._t2_hm_taqdim_yopiq_v1(p_actor, t.qabul_kompaniya_id, true); v_oluvchi := true; end if;
  if v_yopiq is null then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  if cardinality(v_yopiq) > 0 and not exists (select 1 from public.t2_hm_taqdim_el e where e.taqdim_id = t.id and public._t2_hm_taqdim_fayl_ochiq_v1(p_actor, e.fayl_id, e.nom, v_yopiq, v_oluvchi)) then
    return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  return jsonb_build_object('ok', true, 'id', t.id, 'nom', t.nom, 'nishon_turi', t.nishon_turi, 'izoh', t.izoh, 'holat', t.holat, 'vaqt', t.taqdim_vaqti,
    'fayl_soni', t.fayl_soni, 'jami_bayt', t.jami_bayt, 'oluvchi', v_oluvchi,
    'qaytarish_mumkin', (not v_oluvchi) and t.holat = 'faol' and public._t2_hm_taqdim_rol_v1(p_actor, t.yuboruvchi_kompaniya_id, 'taqdim') is not null,
    'fayllar', case when t.holat = 'faol' and (not v_oluvchi or exists (select 1 from public.t2_tomon_aloqa a where a.id = t.aloqa_id and a.holat = 'faol')) then coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'yol', e.yol, 'nom', e.nom, 'raqam', e.raqam, 'bayt', e.bayt, 'mime', e.mime, 'sha256', e.sha256) order by e.yol, e.nom)
          from public.t2_hm_taqdim_el e where e.taqdim_id = t.id and public._t2_hm_taqdim_fayl_ochiq_v1(p_actor, e.fayl_id, e.nom, v_yopiq, v_oluvchi)), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.t2_hm_taqdim_yuklab_v1(p_actor bigint, p_taqdim_id bigint, p_el_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_hm_taqdim%rowtype; e public.t2_hm_taqdim_el%rowtype; v_oluvchi boolean; v_yopiq text[];
begin
  select * into t from public.t2_hm_taqdim where id = p_taqdim_id;
  if not found or t.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  select * into e from public.t2_hm_taqdim_el where id = p_el_id and taqdim_id = t.id;
  if not found then return jsonb_build_object('ok', false, 'code', 'FAYL_TOPILMADI'); end if;
  v_yopiq := public._t2_hm_taqdim_yopiq_v1(p_actor, t.yuboruvchi_kompaniya_id, false); v_oluvchi := false;
  if v_yopiq is null then v_yopiq := public._t2_hm_taqdim_yopiq_v1(p_actor, t.qabul_kompaniya_id, true); v_oluvchi := true; end if;
  if v_yopiq is null then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  if not public._t2_hm_taqdim_fayl_ochiq_v1(p_actor, e.fayl_id, e.nom, v_yopiq, v_oluvchi) then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  if v_oluvchi and not exists (select 1 from public.t2_tomon_aloqa a where a.id = t.aloqa_id and a.holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  if v_oluvchi then
    perform public._t2_hm_trafik_v1(t.qabul_kompaniya_id, null, 0, e.bayt);
    perform public._t2_hm_log_v1(t.qabul_kompaniya_id, null, null, p_actor, 'taqdim_ochildi', left(e.nom, 200));
    perform public._t2_hm_log_v1(t.yuboruvchi_kompaniya_id, null, e.fayl_id, p_actor, 'taqdim_ochildi', left(e.nom, 200));
  end if;
  return jsonb_build_object('ok', true, 'kalit', e.r2_kalit, 'nom', e.nom, 'mime', e.mime, 'bayt', e.bayt, 'sha256', e.sha256, 'raqam', e.raqam);
end $$;

-- ───────────── 3. Hujjat yo'llari: jonli ta'rifdan yamash (langar 1 marta bo'lmasa to'xtaydi; qayta qo'llash - o'zgarishsiz) ─────────────
do $do$
declare r record; v_oid oid; d text; v_n integer;
begin
  for r in select * from (values
    ('t2_tomon_hujjat_ol_v1', 2, $y$z.kompaniya_id = t.qabul_qiluvchi_kompaniya_id and z.holat = 'faol')$y$,
      $y$z.kompaniya_id = t.qabul_qiluvchi_kompaniya_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$),
    ('t2_tomon_hujjat_ol_v1', 2, $y$z.kompaniya_id = q.qabul_qiluvchi_kompaniya_id and z.holat = 'faol')$y$,
      $y$z.kompaniya_id = q.qabul_qiluvchi_kompaniya_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$),
    ('t2_tomon_hujjat_ol_v1', 2, $y$and z.kompaniya_id not in (s.kompaniya_id, s.lab_kompaniya_id)$y$,
      $y$and z.kompaniya_id not in (s.kompaniya_id, s.lab_kompaniya_id) and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id)$y$),
    ('t2_tomon_hujjat_ol_v1', 2, $y$  select * into d from public.t2_document_registry where id = p_document_id and kompaniya_id = v_egasi;$y$,
      $y$  -- Umumiy tekshiruv (murojaat va keyin qo'shiladigan yo'llar uchun ham): hujjat egasiga aloqador kompaniyasida shu odamning fayl ruxsati bo'lsin
  if not public._t2_hujjat_tomon_ochiq_v1(p_actor_id, v_egasi, p_document_id) then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN', 'message', 'Bu hujjatni ko‘rish uchun ruxsatingiz yo‘q.'); end if;
  select * into d from public.t2_document_registry where id = p_document_id and kompaniya_id = v_egasi;$y$),
    ('t2_hujjat_aylanish_hujjat_ol_v1', 2, $y$a.kompaniya_id = s.kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol'$y$,
      $y$a.kompaniya_id = s.kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, a.kompaniya_id, p_document_id)$y$),
    ('t2_hujjat_aylanish_hujjat_ol_v1', 2, $y$a.holat = 'faol' and a.kompaniya_id = x.qabul_kompaniya_id)$y$,
      $y$a.holat = 'faol' and a.kompaniya_id = x.qabul_kompaniya_id and public._t2_hujjat_azo_ochiq_v1(p_actor_id, a.kompaniya_id, p_document_id))$y$),
    ('t2_chizma_fayl_ol_v1', 2, $y$z.kompaniya_id = t.kompaniya_id and z.holat = 'faol')$y$,
      $y$z.kompaniya_id = t.kompaniya_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$),
    ('t2_chizma_fayl_ol_v1', 2, $y$z.foydalanuvchi_id = p_actor_id and z.holat = 'faol'
$y$,
      $y$z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id)
$y$),
    ('t2_nashr_hujjat_ol_v1', 2, $y$     or not public._t2_imzo_grant_v1(p_actor_id, d.kompaniya_id, d.obyekt_id) then$y$,
      $y$     or not exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and z.kompaniya_id <> d.kompaniya_id
          and public.t2_tomon_ruxsat_bor(z.kompaniya_id, d.kompaniya_id, 'hujjat', 'korish', d.obyekt_id) and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id)) then$y$),
    ('t2_foto_dalil_hujjat_ol_v1', 2, $y$'foto', 'korish', f.obyekt_id))$y$,
      $y$'foto', 'korish', f.obyekt_id) and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$),
    ('t2_nashr_nusxa_v1', 3, $y$  if n.hujjat_id is not null then return$y$,
      $y$  -- QR ga faqat o'zi yuklagan nusxani biriktiradi; boshqaning hujjatini - hujjat yozadigan va shu hujjatni o'zi ocha oladigan odam
  if d.actor_id is distinct from p_actor_id and not (public.t2_permission_allowed_v2(d.kompaniya_id, p_actor_id, 'document.write') and public._t2_hujjat_azo_ochiq_v1(p_actor_id, d.kompaniya_id, d.id)) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if n.hujjat_id is not null then return$y$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    if v_n <> 1 then raise exception 'KUTILMAGAN_TANA: %/% topilmadi (%)', r.nom, r.arg, v_n; end if;
    d := pg_get_functiondef(v_oid);
    if position(r.yangi in d) > 0 then continue; end if; -- allaqachon yamalgan
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $do$;

-- ───────────── 4. Huquqlar ─────────────
revoke all on function public._t2_hujjat_azo_ochiq_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hujjat_tomon_ochiq_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hm_taqdim_yopiq_v1(bigint,bigint,boolean) from public, anon, authenticated;
revoke all on function public._t2_hm_taqdim_fayl_ochiq_v1(bigint,bigint,text,text[],boolean) from public, anon, authenticated;
grant execute on function public._t2_hujjat_azo_ochiq_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_hujjat_tomon_ochiq_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_hm_taqdim_yopiq_v1(bigint,bigint,boolean) to service_role;
grant execute on function public._t2_hm_taqdim_fayl_ochiq_v1(bigint,bigint,text,text[],boolean) to service_role;
commit;
