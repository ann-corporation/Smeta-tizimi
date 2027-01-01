-- 20270303160000 — M-29: og'ish sababi, obyektlararo ko'chirish, eski to'g'ridan chiqimlar, tasdiqlangan nomlar va spisaniya holati (bitta o'qish).
-- QO'LLANMAGAN: egasi tasdig'i kerak.
-- NEGA: M-29 jadvali va rasmiy shaklda (1) PTO majburiy yozgan sabab (t2_m29_tasdiq.pto_sabablar) va omborchi sababi
--   (t2_ombor_qayd tur='perasxod') chiqmasdi; (2) obyektlararo ko'chirish (t2_sklad_kochirish_harakat) t2_sklad_harakat da yo'q -
--   qoldiq noto'g'ri edi; (3) tasdiqlangan sinonimlar (t2_material_alias, t2_ombor_lugat) hisobga olinmasdi.
--   t2_sklad_mjsh_holat_v1 faqat oxirgi 24 spisaniyani beradi va qabul qilinganining qatorlarini null qaytarardi (akt bo'sh chiqardi).
-- NIMA: 1) t2_m29_manba_v1 - yangi, FAQAT O'QISH (stable). Hisob yo'q: yozuvlar qanday bo'lsa shunday, taxminiy moslash yo'q.
--       2) t2_sklad_mjsh_holat_v1 - 20270212009200 dagi ta'rif, bitta farq: 'qabul_qilindi' spisaniya qatorlari ham qaytadi
--          (rad etilganlari avvalgidek null).
--       'togridan' - markaziy ombordan obyekt nomiga to'g'ridan yozilgan ESKI chiqimlar (manba 'ombor_chiqim_v1', obyekt_id null, c11_hedef_obyekt_id = obyekt;
--          20270301190000 gacha shunday yozilgan): obyekt skladiga kirim ham, M-29 chiqimi ham emas. Qoida 20270217100000 dagidek: obyekt OLGAN,
--          sarflangani noma'lum. Shuning uchun alohida qaytadi (oy + nom + birlik, soni bilan), «sarf» yoki «kirim» deb qo'shilmaydi. Storno qilingani
--          chiqadi, omborga qaytarilgani ('ombor_chiqim_qaytarish_v1') qaytgan oyida alohida turadi.
--       Omborchi sababining oyi - yozuvning o'zida (malumot.davr, «YYYY-MM»); oyi yo'q eski yozuvda saqlangan sana oyi olinadi va davr_manba = 'sana' deb belgilanadi.
-- Ruxsat: a'zolik + fakt.read yoki warehouse.read + obyekt doirasi (_t2_obyekt_doira_ok: brigadir faqat o'z obyekti); faqat service_role (/api/sb). Jadval, trigger, yozish YO'Q.
-- Orqaga: .rollback.sql (eski ta'rif qaytadi). Tekshiruv: .acceptance.sql, supabase/tests/m29-manba-pglite.mjs.
begin;
set local lock_timeout = '3s';

do $$
begin
  if to_regclass('public.t2_m29_tasdiq') is null or to_regclass('public.t2_m29_hujjat') is null or to_regclass('public.t2_ombor_qayd') is null
     or to_regclass('public.t2_ombor_lugat') is null or to_regclass('public.t2_material_alias') is null
     or to_regclass('public.t2_sklad_kochirish_harakat') is null
     or to_regprocedure('public.t2_sklad_mjsh_holat_v1(bigint,bigint,bigint)') is null
     or to_regprocedure('public._t2_obyekt_doira_ok(bigint,bigint,bigint)') is null
     or (select count(*) from information_schema.columns c where c.table_schema = 'public' and c.table_name = 't2_sklad_harakat'
          and c.column_name in ('c11_hedef_obyekt_id', 'c11_juft_id', 'c11_storno_of_id')) <> 3 then
    raise exception '20270303160000: avval 20261211110000, 20270117000004, 20270212009200, 20270218140000, 20270220100000, 20270301170000 qo''llanishi kerak';
  end if;
end $$;

create or replace function public.t2_m29_manba_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_idlar bigint[]; v_togridan jsonb := '[]'::jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read')
          or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id)
     or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;

  -- Eski to'g'ridan chiqimlar. Ko'p obyektda yo'q: unda ikkinchi so'rov (storno, qaytarish) umuman bajarilmaydi.
  select array_agg(h.id) into v_idlar from public.t2_sklad_harakat h
   where h.kompaniya_id = p_kompaniya_id and h.obyekt_id is null and h.c11_hedef_obyekt_id = p_obyekt_id
     and h.operatsiya = 'rasxod' and h.manba = 'ombor_chiqim_v1' and coalesce(h.holat, 'faol') = 'faol';
  if v_idlar is not null then
    with recursive bog as materialized (
      select coalesce(s.c11_storno_of_id, s.c11_juft_id) as asl, s.manba, s.sana, s.birligi, s.obyomi from public.t2_sklad_harakat s
       where s.kompaniya_id = p_kompaniya_id and coalesce(s.holat, 'faol') = 'faol'
         and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1')
         and coalesce(s.c11_storno_of_id, s.c11_juft_id) = any (v_idlar)
    ), a as (
      select h.id, h.sana, h.nomi, h.birligi, h.obyomi from public.t2_sklad_harakat h
       where h.id = any (v_idlar) and not exists (select 1 from bog b where b.asl = h.id and b.manba <> 'ombor_chiqim_qaytarish_v1')
    ), avlod(asl, id) as (
      -- Tuzatilgan chiqim: yangi yozuv eskisiga c11_juft_id bilan bog'langan. Eskisidan qaytgan mol yangisidan ayriladi (yo'qolmaydi).
      select x, x from unnest(v_idlar) x
      union
      select v.asl, n.id from avlod v join public.t2_sklad_harakat n on n.c11_juft_id = v.id and n.id = any (v_idlar)
    ), y as (
      select to_char(a.sana, 'YYYY-MM') as davr, a.nomi, a.birligi, a.obyomi as berildi, 0::numeric as qaytdi, 1 as soni from a
      union all
      select to_char(b.sana, 'YYYY-MM'), a.nomi, coalesce(b.birligi, a.birligi), 0, b.obyomi, 0 from bog b join avlod v on v.asl = b.asl join a on a.id = v.id where b.manba = 'ombor_chiqim_qaytarish_v1'
    ), g as (
      -- miqdori yozilmagan bitta yozuv ham bo'lsa jami null (noma'lum), 0 emas
      select y.davr, y.nomi, y.birligi, case when count(*) = count(y.berildi) then sum(y.berildi) end as berildi,
             case when count(*) = count(y.qaytdi) then sum(y.qaytdi) end as qaytdi, sum(y.soni) as soni
        from y group by y.davr, y.nomi, y.birligi
    )
    select coalesce(jsonb_agg(jsonb_build_object('davr', g.davr, 'nomi', g.nomi, 'birligi', g.birligi, 'berildi', g.berildi, 'qaytdi', g.qaytdi, 'soni', g.soni)
             order by g.davr, g.nomi, g.birligi), '[]'::jsonb) into v_togridan from g;
  end if;

  with sabab as (
    -- PTO: faqat kuchda bo'lgan spisaniya (rad etilganining sababi hisobotga chiqmaydi). davr - spisaniya oyi.
    select 'pto' as manba, t.davr, (coalesce(t.pto_vaqt, t.tuzildi) at time zone 'Asia/Tashkent')::date as sana, t.id, s->>'nomi' as nomi, s->>'birligi' as birligi, btrim(s->>'sabab') as sabab, 'tanlangan' as davr_manba
      from public.t2_m29_tasdiq t
      cross join lateral jsonb_array_elements(case when jsonb_typeof(t.pto_sabablar) = 'array' then t.pto_sabablar else '[]'::jsonb end) s
     where t.kompaniya_id = p_kompaniya_id and t.obyekt_id = p_obyekt_id and t.holat in ('mjsh_kutmoqda', 'bugalter_kutmoqda', 'qabul_qilindi')
    union all
    -- Omborchi: har saqlash - o'z oyining to'liq nusxasi, shuning uchun har oyning OXIRGI yozuvi olinadi. Oyi aytilmagan eski yozuvlar alohida sanaladi
    -- (bir oyda ikkalasi bo'lsa ikkalasi ham qaytadi, ustunlik oyi tanlanganida - lib/m29).
    select 'omborchi', q.davr, q.sana, q.id, s->>'nom', s->>'birlik', btrim(s->>'izoh'), case when q.aniq then 'tanlangan' else 'sana' end
      from (select distinct on (y.davr, y.aniq) y.* from (
              select x.id, x.sana, x.malumot, coalesce(x.malumot->>'davr' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$', false) as aniq,
                     case when x.malumot->>'davr' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then x.malumot->>'davr' else to_char(x.sana, 'YYYY-MM') end as davr
                from public.t2_ombor_qayd x
               where x.kompaniya_id = p_kompaniya_id and x.obyekt_id = p_obyekt_id and x.tur = 'perasxod') y
             order by y.davr, y.aniq, y.id desc) q
      cross join lateral jsonb_array_elements(case when jsonb_typeof(q.malumot->'qatorlar') = 'array' then q.malumot->'qatorlar' else '[]'::jsonb end) s
  ), nom as (
    select 1 as tartib, a.id, a.alias_nom as alias, a.kanonik_nom_key as kanonik, a.kanonik_birlik_key as birlik, a.kompaniya_id is null as umumiy
      from public.t2_material_alias a where a.holat = 'faol' and (a.kompaniya_id is null or a.kompaniya_id = p_kompaniya_id)
    union all
    select 2, l.id, l.ibora, l.kanonik, l.birlik, false
      from public.t2_ombor_lugat l where l.kompaniya_id = p_kompaniya_id and l.tur = 'material' and l.holat = 'faol'
  ), nom_k as (select n.* from nom n order by n.umumiy, n.tartib, n.id desc limit 10001)
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'sabablar', coalesce((select jsonb_agg(jsonb_build_object('manba', s.manba, 'davr', s.davr, 'sana', s.sana,
        'nomi', s.nomi, 'birligi', s.birligi, 'sabab', s.sabab, 'davr_manba', s.davr_manba) order by s.davr, s.manba, s.id) from sabab s where s.sabab <> '' and coalesce(s.nomi, '') <> ''), '[]'::jsonb),
    'kochirish', coalesce((select jsonb_agg(jsonb_build_object('sana', k.sana, 'tomon', h.tomon, 'nomi', h.nomi, 'birligi', h.birligi, 'miqdor', h.miqdor,
        'raqam', k.raqam) order by k.sana, k.id, h.qator_no)
      from public.t2_sklad_kochirish_harakat h join public.t2_sklad_kochirish k on k.id = h.kochirish_id
     where h.obyekt_id = p_obyekt_id and k.kompaniya_id = p_kompaniya_id and k.holat = 'yozildi'), '[]'::jsonb),
    'togridan', v_togridan,
    'nomlar', coalesce((select jsonb_agg(jsonb_build_object('alias', n.alias, 'kanonik', n.kanonik, 'birlik', n.birlik) order by n.umumiy, n.tartib, n.id desc) from nom_k n), '[]'::jsonb),
    'nomlar_kesildi', (select count(*) > 10000 from nom_k),
    -- Har davr uchun: bajarilgan M-29 (ombor chiqimi) va oxirgi spisaniya holati.
    'davrlar', coalesce((select jsonb_agg(jsonb_build_object('davr', d.davr, 'spisaniya', d.spisaniya, 'bajarildi', d.bajarildi) order by d.davr) from (
        select coalesce(t.davr, h.davr) as davr, t.holat as spisaniya, h.davr is not null as bajarildi
          from (select distinct on (x.davr) x.davr, x.holat from public.t2_m29_tasdiq x
                 where x.kompaniya_id = p_kompaniya_id and x.obyekt_id = p_obyekt_id order by x.davr, x.id desc) t
          full join (select y.davr from public.t2_m29_hujjat y
                      where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = p_obyekt_id and y.holat = 'bajarildi') h on h.davr = t.davr) d), '[]'::jsonb))
    into v;
  return v;
end $$;
comment on function public.t2_m29_manba_v1(bigint, bigint, bigint) is
  'M-29 uchun qo''shimcha manbalar (faqat o''qish): og''ish sabablari (PTO, omborchi), obyektlararo ko''chirish, markaziy ombordan to''g''ridan eski chiqimlar, tasdiqlangan nomlar, davrlar holati. Hisob yo''q.';
revoke all on function public.t2_m29_manba_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_m29_manba_v1(bigint, bigint, bigint) to service_role;

-- 20270212009200 dagi ta'rif; yagona farq - 'qabul_qilindi' ham qatorlari bilan.
create or replace function public.t2_sklad_mjsh_holat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read')
          or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'mjsh', (select jsonb_build_object('id', m.id, 'foydalanuvchi_id', m.foydalanuvchi_id, 'ism', u.ism, 'boshlandi', m.boshlandi,
               'men', m.foydalanuvchi_id = p_actor_id)
               from public.t2_sklad_mjsh m left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
              where m.obyekt_id = p_obyekt_id and m.holat = 'faol'),
    'kutilmoqda', (select jsonb_build_object('id', m.id, 'foydalanuvchi_id', m.foydalanuvchi_id, 'ism', u.ism, 'tayinlandi', m.tayinlandi,
               'men', m.foydalanuvchi_id = p_actor_id,
               'akt_id', (select a.id from public.t2_sklad_mjsh_akt a where a.qabul_mjsh_id = m.id and a.holat = 'kutilmoqda'))
               from public.t2_sklad_mjsh m left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
              where m.obyekt_id = p_obyekt_id and m.holat = 'kutilmoqda'),
    'aktlar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
               select jsonb_build_object('id', a.id, 'holat', a.holat, 'yaratildi', a.yaratildi, 'qabul_vaqt', a.qabul_vaqt,
                 'qabul_ism', u.ism, 'material_soni', jsonb_array_length(a.qoldiq), 'farq_soni', a.farq_soni, 'farqlar', a.farqlar,
                 'qoldiq', case when a.holat = 'kutilmoqda' then a.qoldiq end) x
                 from public.t2_sklad_mjsh_akt a join public.t2_sklad_mjsh m on m.id = a.qabul_mjsh_id
                 left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
                where a.obyekt_id = p_obyekt_id order by a.id desc limit 20) z), '[]'::jsonb),
    'spisaniyalar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
               select jsonb_build_object('id', t.id, 'davr', t.davr, 'holat', t.holat, 'tuzildi', t.tuzildi,
                 'material_soni', jsonb_array_length(t.qatorlar), 'norma_ortiq', t.norma_ortiq, 'pto_sabablar', t.pto_sabablar,
                 'm29_hujjat_id', t.m29_hujjat_id, 'rad_bosqich', t.rad_bosqich, 'rad_sabab', t.rad_sabab,
                 'tuzdi', t.tuzdi, 'men_tuzdim', t.tuzdi = p_actor_id,
                 'qatorlar', case when t.holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda', 'qabul_qilindi') then t.qatorlar end) x
                 from public.t2_m29_tasdiq t where t.obyekt_id = p_obyekt_id order by t.id desc limit 24) z), '[]'::jsonb),
    'tasdiqlanmagan_kirim', (select count(*) from public.t2_sklad_harakat h
               where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0 /* yetkazuvchiga qaytarilgan (minus) yozuv kirim emas, 20270303132000 */
                 and not exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id)),
    'kirimlar', coalesce((select jsonb_agg(jsonb_build_object('sklad_harakat_id', z.id, 'sana', z.sana, 'nomi', z.nomi, 'birligi', z.birligi,
               'miqdor', z.obyomi, 'manba', z.manba) order by z.sana desc, z.id desc) from (
               select h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.manba from public.t2_sklad_harakat h
                where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0 /* yetkazuvchiga qaytarilgan (minus) yozuv kirim emas, 20270303132000 */
                  and not exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id)
                order by h.sana desc, h.id desc limit 100) z), '[]'::jsonb),
    'qoldiq', coalesce((select jsonb_agg(jsonb_build_object('nomi', q.nomi, 'birligi', q.birligi, 'qoldiq', q.qoldiq) order by q.nomi)
               from public.t2_sklad_qoldiq q where q.obyekt_id = p_obyekt_id and q.qoldiq <> 0), '[]'::jsonb))
    into v;
  return v;
end $function$;
revoke all on function public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint) to service_role;
commit;
