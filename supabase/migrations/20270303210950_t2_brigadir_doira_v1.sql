-- 20270303210950 — BRIGADIR DOIRASI v1: brigadir bonus, jarima va tabelni faqat O'Z brigadasiga yozadi.
-- NEGA: hr.tabel.write (brigadirda ham bor) t2_hr_tuzatma_saqla_v1 ga kompaniyaning ISTALGAN xodimiga bonus qoralamasini yozdirardi (tekshiruvda 5 000 000 bonus buxgalterga yozildi; tasdiq payroll.write da).
-- KIM CHEKLANADI: hr.tabel.write bor, lekin hr.write, fakt.write va payroll.write yo'q odam (amalda brigadir). Prorab, kadr, buxgalter va rahbariyat avvalgidek.
-- ENDI:
--   bonus va jarima: faqat o'z brigadasidagi odamga; uni brigadaga boshqa kishi (prorab, kadr) qo'shgan bo'lishi kerak, o'ziga ham yozolmaydi. Brigadasi yo'q brigadir yozolmaydi;
--   tabel: brigadasi bor brigadir faqat o'z odamlariga; hali birorta brigadaga biriktirilmagan brigadir - avvalgidek (tabel tasdig'i hr.write da);
--   brigada: faqat o'zinikini o'zgartiradi, brigadir qilib boshqani tayinlamaydi, boshqa brigadaning odamini o'ziga o'tkazmaydi (aks holda cheklovni o'zi aylanib o'tardi).
-- YAMALGAN (jonli ta'rifdan, langar aynan 1 marta): t2_hr_tuzatma_saqla_v1, t2_hr_tabel_saqla_v1, t2_maydon_brigada_saqla_v1, t2_maydon_brigada_azo_v1. #1359 dagi obyekt doirasi (DD) bilan birga ishlaydi.
-- Jadval/satr o'zgarmaydi, oylik hisobi o'zgarmaydi. Prodga QO'LLANMAGAN. versiya: t2_qator o'qilmaydi.
begin;
set local lock_timeout = '3s';

create or replace function public._t2_hr_brigadir_cheklangan_v1(p_actor bigint, p_kompaniya bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select 'hr.tabel.write' = any (r.x) and not (r.x && array['hr.write', 'fakt.write', 'payroll.write']) from (select public._t2_hm_azo_ruxsat_v1(p_actor, p_kompaniya) as x) r $$;

create or replace function public._t2_hr_brigadir_ozimi_v1(p_actor bigint, p_kompaniya bigint, p_kadr bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_kadr_mustaqil k where k.id = p_kadr and k.kompaniya_id = p_kompaniya and k.foydalanuvchi_id = p_actor) $$;

-- Brigada boshlig'i shu odam (yoki boshlig'i hali tayinlanmagan brigadani o'zi ochgan).
create or replace function public._t2_hr_brigadir_brigada_ozinikimi_v1(p_actor bigint, p_kompaniya bigint, p_brigada bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_maydon_brigada b where b.id = p_brigada and b.kompaniya_id = p_kompaniya
    and (public._t2_hr_brigadir_ozimi_v1(p_actor, p_kompaniya, b.brigadir_kadr_id) or (b.brigadir_kadr_id is null and b.yaratdi_actor_id = p_actor))) $$;

create or replace function public._t2_hr_brigadir_brigadasi_bor_v1(p_actor bigint, p_kompaniya bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_maydon_brigada b where b.kompaniya_id = p_kompaniya and b.holat = 'faol' and public._t2_hr_brigadir_ozimi_v1(p_actor, p_kompaniya, b.brigadir_kadr_id)) $$;

-- Shu oyda brigadirning odamimi. p_pul: pul yozuvi - o'ziga emas va brigadaga boshqa kishi qo'shgan odamga.
create or replace function public._t2_hr_brigadir_odami_v1(p_actor bigint, p_kompaniya bigint, p_kadr bigint, p_oy date, p_pul boolean) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when public._t2_hr_brigadir_ozimi_v1(p_actor, p_kompaniya, p_kadr) then not p_pul
    else exists (select 1 from public.t2_maydon_brigada_azo x join public.t2_maydon_brigada b on b.id = x.brigada_id
      where x.kompaniya_id = p_kompaniya and x.kadr_id = p_kadr and x.dan < (p_oy + interval '1 month')::date and (x.gacha is null or x.gacha >= p_oy)
        and public._t2_hr_brigadir_ozimi_v1(p_actor, p_kompaniya, b.brigadir_kadr_id) and (not p_pul or x.kim is distinct from p_actor)) end $$;

do $do$
declare r record; v_oid oid; d text; v_n integer;
begin
  for r in select * from (values
    ('t2_hr_tuzatma_saqla_v1', 5, $y$  if v_tur is null or v_tur not in ('jarima', 'bonus') then$y$,
      $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and not public._t2_hr_brigadir_odami_v1(p_actor_id, p_kompaniya_id, v_kadr, v_oy, true) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Bonus va jarimani faqat o‘z brigadangizdagi odamga yozasiz. Brigadaga uni prorab yoki kadrlar xodimi qo‘shgan bo‘lishi kerak.'); end if;
  if v_tur is null or v_tur not in ('jarima', 'bonus') then$y$),
    ('t2_hr_tabel_saqla_v1', 5, $y$  perform pg_advisory_xact_lock(hashtextextended('t2_hr_tabel:'$y$,
      $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and public._t2_hr_brigadir_brigadasi_bor_v1(p_actor_id, p_kompaniya_id)
     and exists (select 1 from jsonb_array_elements(p_qatorlar) e where not public._t2_hr_brigadir_odami_v1(p_actor_id, p_kompaniya_id, (e->>'kadr_id')::bigint, v_oy, false)) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Tabelni faqat o‘z brigadangizdagi odamlarga yozasiz.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_hr_tabel:'$y$),
    ('t2_maydon_brigada_saqla_v1', 8, $y$  if v_nom is null or length(v_nom) > 120 then$y$,
      $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and (
       (p_brigadir_kadr_id is not null and not public._t2_hr_brigadir_ozimi_v1(p_actor_id, p_kompaniya_id, p_brigadir_kadr_id))
       or (p_brigada_id is not null and not public._t2_hr_brigadir_brigada_ozinikimi_v1(p_actor_id, p_kompaniya_id, p_brigada_id))) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Faqat o‘z brigadangizni o‘zgartirasiz. Brigadirni prorab yoki kadrlar xodimi tayinlaydi.'); end if;
  if v_nom is null or length(v_nom) > 120 then$y$),
    ('t2_maydon_brigada_azo_v1', 7, $y$  if p_amal is null or p_amal not in ('qosh', 'chiqar') then$y$,
      $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and (not public._t2_hr_brigadir_brigada_ozinikimi_v1(p_actor_id, p_kompaniya_id, p_brigada_id)
       -- boshqa brigadirning odamini o'ziga o'tkazmaydi
       or (p_amal = 'qosh' and exists (select 1 from public.t2_maydon_brigada_azo x join public.t2_maydon_brigada y on y.id = x.brigada_id and y.holat = 'faol'
             where x.kompaniya_id = p_kompaniya_id and x.kadr_id = p_kadr_id and x.brigada_id <> p_brigada_id and x.dan <= p_sana and (x.gacha is null or x.gacha >= p_sana)))) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Bu odam yoki brigada sizniki emas. Boshqa brigadadan odamni prorab yoki kadrlar xodimi o‘tkazadi.'); end if;
  if p_amal is null or p_amal not in ('qosh', 'chiqar') then$y$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    if v_n <> 1 then raise exception 'KUTILMAGAN_TANA: %/% topilmadi (%)', r.nom, r.arg, v_n; end if;
    d := pg_get_functiondef(v_oid);
    if position(r.yangi in d) > 0 then continue; end if; -- allaqachon yamalgan
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $do$;

revoke all on function public._t2_hr_brigadir_cheklangan_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hr_brigadir_ozimi_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hr_brigadir_brigada_ozinikimi_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hr_brigadir_brigadasi_bor_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_hr_brigadir_odami_v1(bigint,bigint,bigint,date,boolean) from public, anon, authenticated;
grant execute on function public._t2_hr_brigadir_cheklangan_v1(bigint,bigint) to service_role;
grant execute on function public._t2_hr_brigadir_ozimi_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_hr_brigadir_brigada_ozinikimi_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_hr_brigadir_brigadasi_bor_v1(bigint,bigint) to service_role;
grant execute on function public._t2_hr_brigadir_odami_v1(bigint,bigint,bigint,date,boolean) to service_role;
commit;
