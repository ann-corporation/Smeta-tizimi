-- T2-BITIM-OBYEKTLARIM-V1 (egasi 08.12, tartib 3: «Obyekt — umumiy maydon, hech kimniki emas»; Fable §2.4; E9).
-- QO'LLANMAYDI (egasi tasdiqlaydi). Jadval YO'Q — bitta o'qish modeli; F7 (t2_bitim reestri) jadvallari MAVJUD deb olinadi (20270212001900).
--
-- t2_bitim_obyektlarim_v1(actor): foydalanuvchi QAYSI obyektlarga qanday munosabatda — ikki yo'ldan, ish joyidan qat'i nazar:
--   (a) A'ZOLIK: o'zi a'zo bo'lgan har faol ish joyining obyektlari (obyekt doirasi _t2_obyekt_doira_ok bilan) -> sabab 'egasi'
--   (b) BITIM:   o'zi a'zo bo'lgan ish joyi TOMON (buyurtmachi/ijrochi/nazoratchi) yoki buyurtmachi vakili bo'lgan bitimlarning obyektlari
--                (t2_bitim_*: KO'P-KO'P, manbadan jonli) -> sabab 'bitim' + rol + bitim turi/nomi
-- Bitta obyekt bir necha munosabat bilan chiqishi mumkin (masalan o'z obyekti + shu obyektdagi sub bitimi). Natija obyekt bo'yicha guruhlanadi.
-- «Ekranni munosabat belgilaydi»: `eng_kuchli` = egasi > buyurtmachi > ijrochi > nazoratchi > vakil — klient shu bo'yicha ekran tanlaydi.
-- Ko'rinish qoidasi E9 dagi bilan BIR XIL (OTORITET _t2_bitim_korish_v1): tomon bo'lmagan bitim va uning pul/hujjatlari ko'rsatilmaydi; PUL YO'Q
-- (summa umuman qaytmaydi). SINOV/test obyektlari (sinovFiltr bilan bir xil so'z qoidasi) sukut chiqarilmaydi (p_sinov = true bilan ko'rinadi).
-- Hajm: foydalanuvchi boshiga <= 200 obyekt. Faqat service_role (shlyuz /api/bitim?umumiy=1). BEGIN/COMMIT yo'q.
set local statement_timeout = '120s';

create or replace function public.t2_bitim_obyektlarim_v1(p_actor_id bigint, p_sinov boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v jsonb;
begin
  if p_actor_id is null or not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  with ish_joylar as (
    select a.kompaniya_id as kid, k.nom as knom
      from public.t2_azolik a join public.t2_kompaniya k on k.id = a.kompaniya_id and k.faol
     where a.foydalanuvchi_id = p_actor_id and a.holat = 'faol'
  ),
  egasi as (
    select o.id as obyekt_id, j.kid, j.knom, 'egasi'::text as sabab, 'egasi'::text as rol, null::bigint as bitim_id, null::text as bitim_turi, null::text as bitim_nom
      from ish_joylar j join public.t2_obyekt o on o.kompaniya_id = j.kid
     where public._t2_obyekt_doira_ok(p_actor_id, j.kid, o.id)
  ),
  bitimli as (
    select ob as obyekt_id, j.kid, j.knom, 'bitim'::text as sabab, m.rol, m.bitim_id, m.turi as bitim_turi, public._t2_bitim_nom_v1(m.bitim_id) as bitim_nom
      from ish_joylar j
      cross join lateral (
        select b.id as bitim_id, b.turi, public._t2_bitim_korish_v1(p_actor_id, j.kid, b.id, null) as rol
          from public.t2_bitim b
         where b.holat <> 'bekor' and b.id in (select public._t2_bitim_nomzod_idlar_v1(j.kid))) m
      cross join lateral unnest(public._t2_bitim_obyektlar_v1(m.bitim_id)) ob
     where m.rol is not null
  ),
  hamma as (
    select * from egasi union all select * from bitimli
  ),
  guruh as (
    select h.obyekt_id,
           jsonb_agg(jsonb_build_object('kompaniya_id', h.kid, 'kompaniya_nom', h.knom, 'sabab', h.sabab, 'rol', h.rol,
                                        'bitim_id', h.bitim_id, 'bitim_turi', h.bitim_turi, 'bitim_nom', h.bitim_nom)
                     order by case h.rol when 'egasi' then 1 when 'buyurtmachi' then 2 when 'ijrochi' then 3 when 'nazoratchi' then 4 else 5 end, h.bitim_id nulls first, h.kid) as munosabatlar,
           min(case h.rol when 'egasi' then 1 when 'buyurtmachi' then 2 when 'ijrochi' then 3 when 'nazoratchi' then 4 else 5 end) as kuch
      from hamma h group by h.obyekt_id
  ),
  royxat as (
    select g.obyekt_id, o.nom, o.tur, o.hudud, o.manzil, o.holat, g.munosabatlar, g.kuch,
           coalesce(p.bosqich, case when o.yakuniy_qabul_sana is not null then 'qabul' else 'qurilish' end) as bosqich,
           (select k.nom from public.t2_kompaniya k where k.id = coalesce(p.boshqaruvchi_kompaniya_id, o.kompaniya_id)) as boshqaruvchi
      from guruh g join public.t2_obyekt o on o.id = g.obyekt_id
      left join public.t2_obyekt_pasport p on p.obyekt_id = o.id
     where coalesce(p_sinov, false) or not public._t2_bitim_sinovmi_v1(o.nom)
     order by g.kuch, o.nom, g.obyekt_id
     limit 200
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'obyekt_id', r.obyekt_id, 'nom', r.nom, 'tur', r.tur, 'hudud', r.hudud, 'manzil', r.manzil, 'holat', r.holat,
           'bosqich', r.bosqich, 'boshqaruvchi', r.boshqaruvchi,
           'eng_kuchli', case r.kuch when 1 then 'egasi' when 2 then 'buyurtmachi' when 3 then 'ijrochi' when 4 then 'nazoratchi' else 'vakil' end,
           'munosabatlar', r.munosabatlar) order by r.kuch, r.nom, r.obyekt_id), '[]'::jsonb)
    into v from royxat r;
  return jsonb_build_object('ok', true, 'obyektlar', v);
end $f$;

comment on function public.t2_bitim_obyektlarim_v1(bigint,boolean) is
  'versiya: texnik. Obyekt umumiy maydon o''qish modeli: foydalanuvchi a''zolik yoki bitim orqali bog''langan obyektlar va har biriga munosabati (egasi/buyurtmachi/ijrochi/nazoratchi/vakil). Pulsiz; sinov chiqariladi.';

do $$ declare f text; begin
  foreach f in array array['public.t2_bitim_obyektlarim_v1(bigint,boolean)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
