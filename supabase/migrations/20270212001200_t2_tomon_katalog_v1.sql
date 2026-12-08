-- T2-TOMON-KATALOG-V1 (egasi 2026-12-08: «Telegramday, <=3 bosish» — har kim tomonni (kompaniya, shaxsiy ish joyi, mutaxassis) topadi va ulanadi).
--
-- NIMA O'ZGARADI (jadval/ustun YO'Q — mavjud jadvallar ustida o'qish modeli + RPC lar; ma'lumot nusxalanmaydi):
--  1) VIEW t2_tomon_ochiq_profil_v — BITTA ochiq tomon profili o'qish modeli. Ikki profil modeli birlashadi:
--       tashkilot  = t2_kompaniya (turi='tashkilot', ochiq_profil=true) + t2_kompaniya_faoliyat (faol)         -> yonalishlar/hudud
--       shaxs      = t2_kompaniya (turi='shaxsiy') + t2_mutaxassis_profil (ochiq=true: ROZILIK) + t2_shaxs_yonalish (faol, ochiq)
--                    + mutaxassis kasbi (t2_yonalish kaliti bo'lsa)                                                -> yonalishlar/hudud/tavsif
--     t2_bz_profil (bozor: telefon, tur) KATALOGGA KIRMAYDI — u bozor bitimi shaxsi, aloqa ma'lumoti yopiq. Telefon/email/INN/rekvizit/narx hech qachon chiqmaydi.
--     SHAXSIY ish joyi katalogda faqat egasi o'zi t2_mutaxassis_profil.ochiq=true qilgan bo'lsa (default yopiq). Tashkilot — t2_kompaniya.ochiq_profil.
--  2) t2_katalog_qidir_v1 (chaqiruvchisi yo'q edi) — shu viewdan: yo'nalish, hudud, matn filtri, STIR belgisi (stir_holat), reyting, «yozish_id» (Suhbat uchun), kursor = kompaniya_id.
--     O'z ish joylari va blok qilingan shaxslar ko'rsatilmaydi.
--  3) t2_tomon_profil_ol_v1 — bitta ochiq profil (kartaning «Batafsil»). t2_tomon_hamkorlar_v1 — mening hamkorlarim + kutayotgan takliflar (t2_tomon_aloqalar_v1 ustiga qo'shimcha maydonlar).
--     t2_tomon_faoliyat_ol_v1 — faoliyat muharriri o'qishi (t2_yonalish katalogi + joriy qatorlar). Yozish — mavjud t2_kompaniya_faoliyat_saqla_v1.
--  4) t2_tomon_taklif_v1 — turi='kontakt' (E7 §2): INN SHART EMAS, lekin qabul qiluvchi OCHIQ profilda bo'lishi kerak (yopiq tomonga INN siz taklif yo'q);
--     spamga qarshi: kuniga 50 ta, rad etilganga 30 kun qayta taklif yo'q, blok qilingan shaxsga yo'q. Qolgan mantiq (handshake, javob, grant) O'ZGARMAGAN.
--  5) Suhbat kontaktlari (t2_suhbat_kontakt) ga TEGILMAYDI: odam<->odam kontakt o'sha jadvalda qoladi; bu yerdagi aloqa — ish munosabati (handshake).
-- Pul arifmetikasi YO'Q. BEGIN/COMMIT yo'q. Faqat service_role. t2_qator o'quvchisi YO'Q (versiya: texnik).
set local statement_timeout = '300s';

create index if not exists t2_kompaniya_ochiq_profil_idx on public.t2_kompaniya (id) where ochiq_profil and faol;

-- ───────────── 1. Yagona ochiq profil o'qish modeli ─────────────
create or replace view public.t2_tomon_ochiq_profil_v with (security_invoker = true) as
  select k.id as kompaniya_id, 'tashkilot'::text as tur, k.nom, k.stir_holat,
         coalesce((select array_agg(kf.yonalish order by kf.yonalish) from public.t2_kompaniya_faoliyat kf
                    where kf.kompaniya_id = k.id and kf.holat = 'faol'), '{}'::text[]) as yonalishlar,
         (select string_agg(distinct kf.hudud, ', ') from public.t2_kompaniya_faoliyat kf
           where kf.kompaniya_id = k.id and kf.holat = 'faol' and kf.hudud is not null) as hudud,
         null::text as tavsif, null::integer as tajriba_yil, null::bigint as foydalanuvchi_id
    from public.t2_kompaniya k
   where k.faol and k.turi = 'tashkilot' and coalesce(k.ochiq_profil, false)
  union all
  select k.id, 'shaxs'::text, f.ism, null::text,
         coalesce((select array_agg(z.y order by z.y) from (
                     select sy.yonalish as y from public.t2_shaxs_yonalish sy
                      where sy.foydalanuvchi_id = f.id and sy.holat = 'faol' and sy.ochiq
                     union
                     select yo.kalit from public.t2_yonalish yo
                      where yo.faol and yo.kalit = case mp.kasb when 'bugalter' then 'buxgalter' else mp.kasb end) z), '{}'::text[]),
         coalesce(nullif(btrim(mp.hudud), ''),
                  (select string_agg(distinct sy.hudud, ', ') from public.t2_shaxs_yonalish sy
                    where sy.foydalanuvchi_id = f.id and sy.holat = 'faol' and sy.ochiq and sy.hudud is not null)),
         mp.haqida, mp.tajriba_yil, f.id
    from public.t2_kompaniya k
    join public.t2_foydalanuvchi f on f.id = k.shaxsiy_egasi_id and f.holat = 'faol'
    join public.t2_mutaxassis_profil mp on mp.foydalanuvchi_id = f.id and mp.ochiq
   where k.faol and k.turi = 'shaxsiy';
revoke all on public.t2_tomon_ochiq_profil_v from public, anon, authenticated;
grant select on public.t2_tomon_ochiq_profil_v to service_role;
comment on view public.t2_tomon_ochiq_profil_v is 'Yagona OCHIQ tomon profili (tashkilot + rozilik bergan shaxs). Telefon/email/INN/rekvizit YO''Q. Ma''lumot nusxalanmaydi.';

-- Suhbat (DM) uchun kim bilan yozish: shaxsiy ish joyi egasi yoki tashkilotning eng birinchi faol rahbari (boss).
create or replace function public._t2_tomon_yozish_id_v1(p_kompaniya_id bigint) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select k.shaxsiy_egasi_id from public.t2_kompaniya k where k.id = p_kompaniya_id and k.turi = 'shaxsiy'),
    (select min(a.foydalanuvchi_id) from public.t2_azolik a join public.t2_foydalanuvchi f on f.id = a.foydalanuvchi_id and f.holat = 'faol'
      where a.kompaniya_id = p_kompaniya_id and a.rol = 'boss' and a.holat = 'faol'))
$$;
revoke all on function public._t2_tomon_yozish_id_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_tomon_yozish_id_v1(bigint) to service_role;

-- ───────────── 2. Katalog qidiruvi ─────────────
create or replace function public.t2_katalog_qidir_v1(
  p_actor_id bigint, p_yonalish text default null, p_hudud text default null, p_matn text default null,
  p_tur text default null, p_limit integer default 20, p_keyin text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_soni integer; v_oxirgi bigint; v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
        v_kid bigint := case when coalesce(p_keyin, '') ~ '^[0-9]{1,18}$' then p_keyin::bigint end;
        v_matn text := nullif(btrim(coalesce(p_matn, '')), '');
        v_hudud text := nullif(btrim(coalesce(p_hudud, '')), '');
begin
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR');
  end if;
  if p_tur is not null and p_tur not in ('shaxs', 'tashkilot') then return jsonb_build_object('ok', false, 'code', 'TUR'); end if;
  if v_matn is not null and length(v_matn) > 80 then return jsonb_build_object('ok', false, 'code', 'MATN'); end if;
  if v_hudud is not null and length(v_hudud) > 80 then return jsonb_build_object('ok', false, 'code', 'HUDUD'); end if;
  if p_yonalish is not null and p_yonalish !~ '^[a-z][a-z0-9_]{1,40}$' then return jsonb_build_object('ok', false, 'code', 'YONALISH'); end if;
  -- LIKE belgilari (%, _, \) qidiruv matni sifatida talqin qilinadi, naqsh sifatida emas
  v_matn := replace(replace(replace(v_matn, '\', '\\'), '%', '\%'), '_', '\_');
  v_hudud := replace(replace(replace(v_hudud, '\', '\\'), '%', '\%'), '_', '\_');

  with sahifa as (
    select p.* from public.t2_tomon_ochiq_profil_v p
     where (p_tur is null or p.tur = p_tur)
       and (p_yonalish is null or p_yonalish = any (p.yonalishlar))
       and (v_hudud is null or p.hudud ilike '%' || v_hudud || '%')
       and (v_matn is null or p.nom ilike '%' || v_matn || '%')
       and (v_kid is null or p.kompaniya_id > v_kid)
       and not exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = p.kompaniya_id and a.holat = 'faol')
       and (p.foydalanuvchi_id is null or (p.foydalanuvchi_id <> p_actor_id and not public._t2_suhbat_blok_v1(p_actor_id, p.foydalanuvchi_id)))
     order by p.kompaniya_id limit v_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
              'tur', s.tur, 'id', s.kompaniya_id, 'kompaniya_id', s.kompaniya_id, 'nom', s.nom, 'stir_holat', s.stir_holat,
              'yonalishlar', to_jsonb(s.yonalishlar), 'hudud', s.hudud, 'tajriba_yil', s.tajriba_yil, 'tavsif', left(s.tavsif, 240),
              'yozish_id', public._t2_tomon_yozish_id_v1(s.kompaniya_id),
              'reyting', (select avg(b.ball) from public.t2_baho b where b.baholangan_kompaniya_id = s.kompaniya_id),
              'baho_soni', (select count(*) from public.t2_baho b where b.baholangan_kompaniya_id = s.kompaniya_id)
            ) order by s.kompaniya_id), '[]'::jsonb),
         count(*), max(s.kompaniya_id)
    into v, v_soni, v_oxirgi
    from sahifa s;
  return jsonb_build_object('ok', true, 'qatorlar', v, 'keyin', case when v_soni = v_limit then v_oxirgi::text end);
end $$;

-- Bitta ochiq tomon profili (karta «Batafsil»). Yopiq/yo'q profil — TOPILMADI (mavjudligi bildirilmaydi).
create or replace function public.t2_tomon_profil_ol_v1(p_actor_id bigint, p_tomon_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p public.t2_tomon_ochiq_profil_v;
begin
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR');
  end if;
  select * into p from public.t2_tomon_ochiq_profil_v where kompaniya_id = p_tomon_id;
  if not found or (p.foydalanuvchi_id is not null and public._t2_suhbat_blok_v1(p_actor_id, p.foydalanuvchi_id)) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
  end if;
  return jsonb_build_object('ok', true, 'profil', jsonb_build_object(
    'tur', p.tur, 'kompaniya_id', p.kompaniya_id, 'nom', p.nom, 'stir_holat', p.stir_holat, 'hudud', p.hudud,
    'tavsif', p.tavsif, 'tajriba_yil', p.tajriba_yil, 'yozish_id', public._t2_tomon_yozish_id_v1(p.kompaniya_id),
    'yonalishlar', coalesce((select jsonb_agg(jsonb_build_object('kalit', y.kalit, 'nom', y.nom, 'nom_ru', y.nom_ru) order by y.tartib, y.kalit)
                               from public.t2_yonalish y where y.kalit = any (p.yonalishlar)), '[]'::jsonb),
    'reyting', (select avg(b.ball) from public.t2_baho b where b.baholangan_kompaniya_id = p.kompaniya_id),
    'baho_soni', (select count(*) from public.t2_baho b where b.baholangan_kompaniya_id = p.kompaniya_id)));
end $$;

-- ───────────── 3. Hamkorlarim: t2_tomon_aloqalar_v1 + qarshi tomon belgilari + boshqa ish joylaridagi kutayotgan takliflar soni ─────────────
create or replace function public.t2_tomon_hamkorlar_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_boshqa integer;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(x.e || jsonb_build_object(
            'qarshi_tur', c.turi, 'qarshi_stir_holat', c.stir_holat,
            'qarshi_yozish_id', public._t2_tomon_yozish_id_v1(c.id)) order by (x.e->>'id')::bigint desc), '[]'::jsonb)
    into v
    from jsonb_array_elements(public.t2_tomon_aloqalar_v1(p_actor_id, p_kompaniya_id)) x(e)
    left join public.t2_kompaniya c on c.id = nullif(x.e->>'qarshi_kompaniya_id', '')::bigint
   where x.e->>'holat' in ('taklif', 'faol', 'toxtatilgan');
  select count(*) into v_boshqa
    from public.t2_tomon_aloqa a
    join public.t2_azolik z on z.kompaniya_id = a.qabul_kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol'
         and public._t2_tomon_rol_ok(z.rol, 'boshqarish')
   where a.holat = 'taklif' and a.qabul_kompaniya_id <> p_kompaniya_id;
  return jsonb_build_object('ok', true, 'aloqalar', v, 'boshqa_kutayotgan', v_boshqa);
end $$;

-- ───────────── 4. Faoliyat muharriri o'qishi (yozish — mavjud t2_kompaniya_faoliyat_saqla_v1). yonalishlar: BARCHA faol katalog (qollanish bilan); muharrir 'tashkilot' ni, katalog filtri hammasini ishlatadi ─────────────
create or replace function public.t2_tomon_faoliyat_ol_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare k public.t2_kompaniya;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into k from public.t2_kompaniya where id = p_kompaniya_id;
  return jsonb_build_object('ok', true, 'turi', k.turi, 'ochiq_profil', coalesce(k.ochiq_profil, false), 'stir_holat', k.stir_holat,
    'yonalishlar', coalesce((select jsonb_agg(jsonb_build_object('kalit', y.kalit, 'nom', y.nom, 'nom_ru', y.nom_ru, 'guruh', y.guruh, 'qollanish', to_jsonb(y.qollanish)) order by y.tartib, y.kalit)
                               from public.t2_yonalish y where y.faol), '[]'::jsonb),
    'faoliyat', coalesce((select jsonb_agg(jsonb_build_object('yonalish', f.yonalish, 'hudud', f.hudud, 'izoh', f.izoh) order by f.yonalish)
                            from public.t2_kompaniya_faoliyat f where f.kompaniya_id = p_kompaniya_id and f.holat = 'faol'), '[]'::jsonb));
end $$;

-- ───────────── 5. Handshake: turi='kontakt' (katalogdan «Hamkor bo'lish») ─────────────
create or replace function public.t2_tomon_taklif_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qabul_kompaniya_id bigint, p_qabul_inn text, p_qabul_nom text, p_taklif_rol text, p_qabul_rol text, p_turi text, p_nom text, p_izoh text, p_kod_xesh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_qabul bigint := p_qabul_kompaniya_id; v_inn text := nullif(btrim(coalesce(p_qabul_inn, '')), '');
  v_id bigint; v_old public.t2_tomon_aloqa;
  v_kontakt boolean := lower(btrim(coalesce(nullif(p_turi, ''), 'shartnoma'))) = 'kontakt';
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_aloqa where taklif_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true, 'kod_kerak', v_old.qabul_kompaniya_id is null); end if;
  end if;
  if length(btrim(coalesce(p_taklif_rol, ''))) < 2 or length(btrim(coalesce(p_qabul_rol, ''))) < 2 then
    return jsonb_build_object('ok', false, 'code', 'ROL_KERAK', 'error', 'Ikkala tomonning roli kerak (masalan: pudratchi / zakazchik)');
  end if;
  if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_NOTOGRI', 'error', 'INN 9 raqamdan iborat bo''lishi kerak'); end if;
  if v_kontakt then
    -- Katalogdan ulanish: faqat OCHIQ profilga (INN siz). Yopiq tomonga — INN yoki taklif kodi bilan (oddiy yo'l).
    if v_qabul is null then return jsonb_build_object('ok', false, 'code', 'KONTAKT_TOMON_KERAK', 'error', 'Kontakt uchun tomon tanlanishi kerak'); end if;
    if not exists (select 1 from public.t2_tomon_ochiq_profil_v p where p.kompaniya_id = v_qabul) then
      return jsonb_build_object('ok', false, 'code', 'PROFIL_YOPIQ', 'error', 'Bu tomon profili katalogda ochiq emas');
    end if;
    if exists (select 1 from public.t2_tomon_ochiq_profil_v p where p.kompaniya_id = v_qabul and p.foydalanuvchi_id is not null
                  and public._t2_suhbat_blok_v1(p_actor_id, p.foydalanuvchi_id)) then
      return jsonb_build_object('ok', false, 'code', 'PROFIL_YOPIQ', 'error', 'Bu tomon profili katalogda ochiq emas');
    end if;
    if (select count(*) from public.t2_tomon_aloqa a where a.taklif_kompaniya_id = p_kompaniya_id and lower(a.turi) = 'kontakt' and a.taklif_vaqti > now() - interval '1 day') >= 50 then
      return jsonb_build_object('ok', false, 'code', 'LIMIT_KUN', 'error', 'Bir kunda 50 tadan ortiq taklif yuborib bo''lmaydi');
    end if;
    if exists (select 1 from public.t2_tomon_aloqa a where a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = v_qabul and lower(a.turi) = 'kontakt'
                  and a.holat = 'rad' and a.javob_vaqti > now() - interval '30 days') then
      return jsonb_build_object('ok', false, 'code', 'RAD_30_KUN', 'error', 'Taklif yaqinda rad etilgan — 30 kundan keyin qayta urinib ko''ring');
    end if;
  elsif v_qabul is null and v_inn is not null then
    select k.id into v_qabul from public.t2_kompaniya k where k.inn = v_inn and k.faol and k.id <> p_kompaniya_id order by k.id limit 1;
  elsif v_qabul is not null and not exists (select 1 from public.t2_kompaniya k where k.id = v_qabul and k.inn is not null and k.inn = v_inn) then
    return jsonb_build_object('ok', false, 'code', 'INN_MOS_EMAS', 'error', 'Kompaniya INN si mos emas — avval INN bo''yicha qidiring');
  end if;
  if v_qabul is not null then
    if v_qabul = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OZI', 'error', 'Kompaniya o''zi bilan aloqa o''rnata olmaydi'); end if;
    if not exists (select 1 from public.t2_kompaniya k where k.id = v_qabul and k.faol) then
      return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_YOQ', 'error', 'Kompaniya topilmadi');
    end if;
    if exists (select 1 from public.t2_tomon_aloqa a
                where least(a.taklif_kompaniya_id, a.qabul_kompaniya_id) = least(p_kompaniya_id, v_qabul)
                  and greatest(a.taklif_kompaniya_id, a.qabul_kompaniya_id) = greatest(p_kompaniya_id, v_qabul)
                  and lower(a.turi) = lower(btrim(coalesce(nullif(p_turi, ''), 'shartnoma'))) and lower(a.taklif_rol) = lower(btrim(p_taklif_rol)) and lower(a.qabul_rol) = lower(btrim(p_qabul_rol))
                  and a.holat in ('taklif','faol','toxtatilgan')) then
      return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'error', 'Bu tomon bilan shu turdagi aloqa allaqachon mavjud');
    end if;
  elsif p_kod_xesh is null or length(p_kod_xesh) < 32 then
    return jsonb_build_object('ok', false, 'code', 'KOD_KERAK', 'error', 'Tizimda topilmagan tomon uchun taklif kodi kerak');
  end if;
  insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, nom, qabul_nom, qabul_inn, kod_xesh, kod_muddati, holat, taklif_actor_id, izoh, operation_id)
  values (p_kompaniya_id, v_qabul, btrim(p_taklif_rol), btrim(p_qabul_rol), lower(btrim(coalesce(nullif(p_turi, ''), 'shartnoma'))), nullif(btrim(coalesce(p_nom, '')), ''),
          nullif(btrim(coalesce(p_qabul_nom, '')), ''), v_inn,
          case when v_qabul is null then p_kod_xesh end, case when v_qabul is null then now() + interval '7 days' end,
          'taklif', p_actor_id, nullif(btrim(coalesce(p_izoh, '')), ''), p_operation_id)
  returning id into v_id;
  perform public._t2_tomon_hodisa_yoz(v_id, null, p_kompaniya_id, p_actor_id, 'taklif', p_izoh, jsonb_build_object('qabul_kompaniya_id', v_qabul, 'taklif_rol', p_taklif_rol, 'qabul_rol', p_qabul_rol));
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'taklif', 'kod_kerak', v_qabul is null);
end $$;

-- ───────────── 6. Grantlar (faqat service_role; shlyuz /api/tomon) ─────────────
do $$ declare f text; begin
  foreach f in array array[
    'public.t2_katalog_qidir_v1(bigint,text,text,text,text,integer,text)',
    'public.t2_tomon_profil_ol_v1(bigint,bigint)',
    'public.t2_tomon_hamkorlar_v1(bigint,bigint)',
    'public.t2_tomon_faoliyat_ol_v1(bigint,bigint)',
    'public.t2_tomon_taklif_v1(bigint,bigint,bigint,text,text,text,text,text,text,text,text,uuid)',
    'public.t2_kompaniya_faoliyat_saqla_v1(bigint,bigint,jsonb,uuid)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
