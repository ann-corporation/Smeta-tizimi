-- 20270219120000 — TA'MINOT NAZORATI va F-2 narx signali serverda (docs/TAMINOT_NAZORAT.md). FAQAT FAYL: prodga QO'LLANMAGAN.
-- Bu KO'CHIRISH: ilgari brauzerda hisoblangan xulosa (frontend/src/lib/taminot-nazorat) shu yerda bir marta hisoblanadi va keshdan o'qiladi.
--   Natija brauzer hisobi bilan aynan bir xil: supabase/tests/taminot-nazorat-pglite.mjs (bir xil sintetik ma'lumotda ikkalasi solishtiriladi).
-- FAQAT O'QISH + kesh (t2_hisob_kesh). Yangi jadval va trigger YO'Q: kesh o'z tor izi bilan yangilanadi (kirim, narx kuzatuvi, juft, lug'at, akt).
-- Narx QQS siz; null = noma'lum (0 emas). Pul (narx x miqdor, farq, yig'indi) — numeric va _t2_pul_yaxlit_v1. Mediana va foiz — statistika (float8,
--   brauzerdagi bilan bir xil amallar), pul emas.
-- Ruxsat: kirimlar document.read; narx — faqat narx.read bor bo'lsa (bo'lmasa narxlar noma'lum, narxRuxsat=false); smeta narxi — smeta.read + f2.read + narx.read;
--   F-2 signali narx.read + document.read; yopilgan aktlar — yana f2.read + smeta.read. Tekshiruv doim keshdan OLDIN, bayroqlar kesh kalitida.
-- Orqaga: .rollback.sql. Tekshiruv: .acceptance.sql.
begin;

-- Nomlarni tartiblash (teng qiymatda): brauzerdagi localeCompare kabi. ICU yo'q bazada (pglite) — "C".
do $$
begin
  if exists (select 1 from pg_collation c where c.collname = 't2_narx_tartib' and c.collnamespace = 'public'::regnamespace) then return; end if;
  begin
    execute 'create collation public.t2_narx_tartib (provider = icu, locale = ''und'')';
  exception when others then
    execute 'create collation public.t2_narx_tartib from "C"';
  end;
end $$;

-- 1. Kichik yordamchilar -----------------------------------------------------------------------------------------------------------------
create or replace function public._t2_narx_nazorat_toza_v1(p_matn text)
returns text language sql immutable parallel safe set search_path = public, pg_temp as $$
  select nullif(btrim(p_matn, E' \t\n\r\f\u000B\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'), '')
$$;

-- Birlik kodi; tanilmagan birlik ham boshqasi bilan aralashmaydi ('?' + o'z yozuvi). Bo'sh — null.
create or replace function public._t2_narx_nazorat_birlik_v1(p_birligi text)
returns text language plpgsql immutable parallel safe set search_path = public, pg_temp as $$
declare b text := public._t2_narx_nazorat_toza_v1(p_birligi); k text; n text;
begin
  if b is null then return null; end if;
  k := public.t2_ombor_birlik_v1(b);
  n := case k when 'mt' then 'm' when 'mogm' then 'm' when 'pogm' then 'm' when 'metr' then 'm' when 'pochka' then 'pachka' else k end;
  if n in ('kg', 'tn', 'm', 'km', 'm2', 'm3', 'l', 'sht', 'rulon', 'komplekt', 'upak', 'pachka', 'paket', 'meshok') then return n; end if;
  return '?' || nullif(k, '');
end $$;

-- Material kaliti: nom kaliti | birlik kodi. Nom yoki birlik bo'sh — null.
create or replace function public._t2_narx_nazorat_kalit_v1(p_nomi text, p_birligi text)
returns text language sql immutable parallel safe set search_path = public, pg_temp as $$
  select nullif(public.t2_ombor_kalit_v1(p_nomi), '') || '|' || public._t2_narx_nazorat_birlik_v1(p_birligi)
$$;

-- Tartiblangan ro'yxat medianasi (toq — o'rtadagisi, juft — o'rtadagi ikkitasining o'rtachasi); bo'sh — null.
create or replace function public._t2_narx_nazorat_mediana_v1(p float8[])
returns float8 language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when coalesce(cardinality(p), 0) = 0 then null when cardinality(p) % 2 = 1 then p[(cardinality(p) + 1) / 2]
              else (p[cardinality(p) / 2] + p[cardinality(p) / 2 + 1]) / 2 end
$$;

create or replace function public._t2_narx_nazorat_foiz_v1(p float8, p_asos float8)
returns float8 language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when p is null or p_asos is null or p_asos <= 0 then null else ((p - p_asos) / p_asos) * 100 end
$$;

-- (narx - asos) x miqdor, faqat musbat qismi; miqdor 0 yoki noma'lum — null. Asos statistikadan (float8) keladi: eng qisqa o'nli yozuvi olinadi.
create or replace function public._t2_narx_nazorat_ortiqcha_v1(p_narx numeric, p_asos float8, p_miqdor numeric)
returns numeric language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when p_narx is null or p_asos is null or p_miqdor is null or p_miqdor <= 0 then null
              when p_narx > p_asos::text::numeric then public._t2_pul_yaxlit_v1((p_narx - p_asos::text::numeric) * p_miqdor) else 0 end
$$;

-- Bir yil oldingi shu kun (matn): 12 oylik oyna chegarasi.
create or replace function public._t2_narx_nazorat_yil_oldin_v1(p_sana text)
returns text language sql immutable parallel safe set search_path = public, pg_temp as $$
  select (left(p_sana, 4)::integer - 1)::text || substr(p_sana, 5)
$$;

-- Ombor lug'ati kaliti (lib/ombor-moslash/lugat.ts lugatKalit, material): beton sinfi -> marka, q/h yozilishi.
create or replace function public._t2_narx_nazorat_lugat_kalit_v1(p_nomi text)
returns text language plpgsql immutable parallel safe set search_path = public, pg_temp as $fn$
declare
  t text := lower(normalize(coalesce(p_nomi, ''), NFKC)); h constant text := '(?<![a-zа-яёўқғҳіїєґ0-9])';
  r record; v_qism text[]; v_mos text[]; v_bor text[] := '{}'; v_x text; v_oldin text; v_out text[] := '{}'; i integer; v_beton boolean;
begin
  v_beton := t ~ (h || '(?:beton|бетон|rastvor|раствор)');
  t := regexp_replace(t, h || '[mм]\s*-?\s*([0-9]{3})(?![0-9])', ' mrk\1 ', 'g');
  if v_beton then
    for r in select * from (values ('3[.,]5', 50), ('7[.,]5', 100), ('12[.,]5', 150), ('22[.,]5', 300), ('5', 75), ('10', 150), ('15', 200), ('20', 250), ('25', 350),
                                   ('30', 400), ('35', 450), ('40', 500), ('45', 600)) v(sinf, marka) loop
      t := regexp_replace(t, h || '(?:b\s*-?\s*|в-?)' || r.sinf || '(?![0-9])' || case when r.sinf ~ '5$' and r.sinf ~ ',' then '' else '(?![.,]5(?![0-9]))' end,
                          ' mrk' || r.marka || ' ', 'g');
    end loop;
  end if;
  -- Takror marka («M200 (B15)») bittaga qisqaradi.
  v_qism := regexp_split_to_array(t, 'mrk[0-9]+');
  select coalesce(array_agg(m[1]), '{}') into v_mos from regexp_matches(t, '(mrk[0-9]+)', 'g') m;
  t := v_qism[1];
  for i in 1 .. cardinality(v_mos) loop
    if v_mos[i] = any (v_bor) then t := t || ' '; else t := t || v_mos[i]; v_bor := v_bor || v_mos[i]; end if;
    t := t || v_qism[i + 1];
  end loop;
  foreach v_x in array string_to_array(public.t2_ombor_kalit_v1(t), ' ') loop
    v_x := case v_x when 'gisht' then 'kirpich' when 'kirpichi' then 'kirpich' when 'bloklar' then 'blok' when 'taxta' then 'doska' when 'doskalar' then 'doska'
                    when 'betoni' then 'beton' when 'betonli' then 'beton' else v_x end;
    if v_x !~ '^[0-9]' then v_x := regexp_replace(replace(v_x, 'q', 'k'), '(?<![csgk])h', 'x', 'g'); end if;
    if v_oldin is distinct from v_x then v_out := v_out || v_x; end if;
    v_oldin := v_x;
  end loop;
  return array_to_string(v_out, ' ');
end $fn$;

-- 2. Manbalar ------------------------------------------------------------------------------------------------------------------------------
-- Narx kuzatuvlari (kirim va faktura). Storno qilingan kirimniki kirmaydi; ombor tuzatishi (ombor_tuzat_storno_v1) faqat c11_juft_id bilan bog'lanadi.
create or replace function public._t2_narx_nazorat_kuzatuv_v1(p_kompaniya_id bigint)
returns table(id bigint, kirim boolean, harakat_id bigint, kalit text, narx numeric, nf float8, nds text, ishonch text, sana text, kun date, taminotchi text, hujjat text)
language sql stable security definer set search_path = public, pg_temp rows 5000 as $$
  with x as materialized (
    select z.id, z.manba_tur = 'prixod' as kirim, case when z.manba_tur = 'prixod' then z.manba_id end as hid, z.narx, z.nds_holati, z.ishonch, z.sana,
           coalesce(public._t2_narx_nazorat_toza_v1(z.manba_snapshot->>'nom'), z.nom_key, '') as nomi,
           coalesce(public._t2_narx_nazorat_toza_v1(z.manba_snapshot->>'birlik'), z.birlik_key, '') as birligi,
           public._t2_narx_nazorat_toza_v1(z.manba_snapshot->>'postavshik') as taminotchi, public._t2_narx_nazorat_toza_v1(z.manba_snapshot->>'hujjat_raqam') as hujjat
      from public.t2_narx_kuzatuv z
     where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol' and z.manba_tur in ('prixod', 'faktura') and z.narx > 0
  ), st as materialized (
    select distinct coalesce(h.c11_storno_of_id, h.c11_juft_id) as hid from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1')
  ), nm as materialized (
    select d.nomi, d.birligi, public._t2_narx_nazorat_kalit_v1(d.nomi, d.birligi) as kalit from (select distinct x.nomi, x.birligi from x) d
  )
  select x.id, x.kirim, x.hid, nm.kalit, x.narx, x.narx::float8, case when x.nds_holati in ('nds_siz', 'nds_bilan') then 'siz' else 'nomalum' end,
         case when x.ishonch in ('tasdiqlangan', 'kuzatilgan') then x.ishonch else 'taxminiy' end, to_char(x.sana, 'YYYY-MM-DD'), x.sana, x.taminotchi, x.hujjat
    from x join nm on nm.nomi = x.nomi and nm.birligi = x.birligi
   where not exists (select 1 from st where st.hid = x.hid)
$$;

-- Haqiqiy tashqi kirimlar + narxi (faqat kuzatuvdan). Storno qilinganlar va ichki berish (c11_berdim_obyekt_v1) chiqariladi.
create or replace function public._t2_narx_nazorat_kirim_v1(p_kompaniya_id bigint, p_narxli boolean)
returns table(id bigint, sana text, kun date, nomi text, birligi text, kalit text, miqdor numeric, narx numeric, nds text, ishonch text, taminotchi text, tk text, obyekt_id bigint, hujjat text)
language sql stable security definer set search_path = public, pg_temp rows 20000 as $$
  with bekor as materialized (
    select distinct coalesce(h.c11_storno_of_id, h.c11_juft_id) as hid from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1')
  ), x as materialized (
    select h.id, h.sana, coalesce(public._t2_narx_nazorat_toza_v1(h.nomi), '') as nomi, coalesce(public._t2_narx_nazorat_toza_v1(h.birligi), '') as birligi, h.obyomi::numeric as miqdor,
           public._t2_narx_nazorat_toza_v1(h.postavshik) as taminotchi, coalesce(h.obyekt_id, h.c11_hedef_obyekt_id) as obyekt_id, public._t2_narx_nazorat_toza_v1(h.c11_sf_tasdiq) as hujjat
      from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod' and h.sana is not null
       and coalesce(h.manba, '') not in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1', 'c11_berdim_obyekt_v1')
       and not exists (select 1 from bekor b where b.hid = h.id)
  ), nm as materialized (
    select d.nomi, d.birligi, public._t2_narx_nazorat_kalit_v1(d.nomi, d.birligi) as kalit from (select distinct x.nomi, x.birligi from x) d
  ), tm as materialized (
    select d.taminotchi, nullif(public.t2_ombor_kalit_v1(d.taminotchi), '') as tk from (select distinct x.taminotchi from x where x.taminotchi is not null) d
  ), k as materialized (
    select distinct on (z.harakat_id) z.harakat_id, z.narx, z.nds, z.ishonch, z.hujjat
      from public._t2_narx_nazorat_kuzatuv_v1(case when p_narxli then p_kompaniya_id end) z where z.harakat_id is not null order by z.harakat_id, z.id desc
  )
  select x.id, to_char(x.sana, 'YYYY-MM-DD'), x.sana, x.nomi, x.birligi, nm.kalit, x.miqdor, k.narx, k.nds, k.ishonch, x.taminotchi, tm.tk, x.obyekt_id, coalesce(x.hujjat, k.hujjat)
    from x join nm on nm.nomi = x.nomi and nm.birligi = x.birligi left join tm on tm.taminotchi = x.taminotchi left join k on k.harakat_id = x.id
$$;

-- Smeta narxlari: shu kunda hisoblangan narx dinamikasi keshidan (t2_obyekt_narx_kesh) — birinchi 60 obyekt, har ro'yxatdan birinchi 50 resurs.
-- Bu cheklovlar brauzer hisobidan aynan ko'chirilgan.
create or replace function public._t2_narx_nazorat_smeta_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_bugun date)
returns table(kalit text, narx float8) language sql stable security definer set search_path = public, pg_temp rows 5000 as $$
  with ob as (
    select o.id from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' order by o.nom, o.id limit 60
  ), r as materialized (
    select e.v->>'nom' as nom, e.v->>'birlik' as birlik, (e.v->>'baza_narx')::float8 as narx
      from ob join public.t2_obyekt_narx_kesh nk on nk.obyekt_id = ob.id and nk.kompaniya_id = p_kompaniya_id and nk.hisob_sana = p_bugun
      cross join lateral (values (nk.paket->'resurslar'), (nk.paket->'nomalum_resurslar')) s(xs)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(s.xs) = 'array' then s.xs else '[]'::jsonb end) with ordinality e(v, n)
     where (p_obyekt_id is null or ob.id = p_obyekt_id) and e.n <= 50 and jsonb_typeof(e.v->'baza_narx') = 'number'
  ), nm as materialized (
    select d.nom, d.birlik, public._t2_narx_nazorat_kalit_v1(d.nom, d.birlik) as kalit from (select distinct r.nom, r.birlik from r where r.narx > 0) d
  )
  select nm.kalit, r.narx from r join nm on nm.nom = r.nom and nm.birlik is not distinct from r.birlik where r.narx > 0 and nm.kalit is not null
$$;

-- Tasdiqlangan nom juftlari: kirimdagi material kaliti -> 1C dagi kalit (oxirgi tasdiq). Jadval hali yo'q bo'lsa — bo'sh.
create or replace function public._t2_narx_nazorat_juft_v1(p_kompaniya_id bigint)
returns table(kirim text, manba text) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if to_regclass('public.t2_narx_nom_juft') is null then return; end if;
  return query execute $q$
    select distinct on (z.a) z.a, z.b from (
      select j.id, public._t2_narx_nazorat_kalit_v1(j.kirim_nom, j.kirim_birlik) as a, public._t2_narx_nazorat_kalit_v1(j.manba_nom, j.manba_birlik) as b
        from public.t2_narx_nom_juft j where j.kompaniya_id = $1) z
     where z.a is not null and z.b is not null order by z.a, z.id desc $q$ using p_kompaniya_id;
end $$;

-- Kompaniyaning choragi va QQS siz deb belgilangan katalog narxlari + sayt platforma katalogidan topgan qatorlar (p_qosh: [{narx, chorak}]).
create or replace function public._t2_narx_nazorat_katalog_v1(p_kompaniya_id bigint, p_kalit text, p_qosh jsonb)
returns table(chorak text, narx float8) language sql stable security definer set search_path = public, pg_temp as $$
  with ma as materialized (
    select z.id, z.yil || '-Q' || z.kvartal as chorak from public.t2_narx_manba z
     where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol' and z.tur = 'katalog' and z.nds_holati = 'nds_siz' and z.yil is not null and z.kvartal is not null
     order by z.yangilandi desc limit 100
  ), x as materialized (
    select ma.chorak, z.nom, z.birlik, z.narx from ma join public.t2_narx_manba_qator z on z.manba_id = ma.id and z.kompaniya_id = p_kompaniya_id where z.narx > 0
  ), b as materialized (
    select d.birlik from (select distinct x.birlik from x) d where public._t2_narx_nazorat_birlik_v1(d.birlik) = split_part(p_kalit, '|', 2)
  ), n as materialized (
    select d.nom from (select distinct x.nom from x join b on b.birlik = x.birlik) d where public.t2_ombor_kalit_v1(d.nom) = split_part(p_kalit, '|', 1)
  )
  select x.chorak, x.narx::float8 from x join b on b.birlik = x.birlik join n on n.nom = x.nom
  union all
  select e->>'chorak', (e->>'narx')::float8 from jsonb_array_elements(coalesce(p_qosh, '[]'::jsonb)) e
$$;

-- 3. Ta'minot xulosasi ---------------------------------------------------------------------------------------------------------------------
-- p_kalit null — hamma material va ta'minotchi; p_kalit berilsa — bitta material to'liq (kirimlar, oylar, tarqoqlik, to'rt narx).
create or replace function public._t2_narx_nazorat_hisob_v1(p_kompaniya_id bigint, p_dan text, p_obyekt_id bigint, p_narxli boolean, p_smetali boolean, p_bugun date,
  p_kalit text default null, p_katalog jsonb default null, p_limit integer default null)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
with k0 as materialized (
  select * from public._t2_narx_nazorat_kirim_v1(p_kompaniya_id, p_narxli)
), d0 as materialized (
  select k0.*, substr(k0.sana, 1, 7) as oy from k0
   where (p_dan is null or k0.sana collate "C" >= p_dan) and (p_obyekt_id is null or k0.obyekt_id = p_obyekt_id) and (p_kalit is null or k0.kalit = p_kalit)
), tanlov as materialized (
  -- Bir materialda QQS holati ma'lum va noma'lum narxlar aralashsa, bittasi solishtiriladi: soni ko'pi, teng bo'lsa — ma'lumi.
  select d0.kalit, count(*) filter (where d0.nds = 'nomalum') > count(*) filter (where d0.nds <> 'nomalum') as nomalum
    from d0 where d0.narx is not null and d0.kalit is not null group by d0.kalit
), d1 as materialized (
  select d0.*, d0.narx is null as narxsiz_edi, d0.narx is not null and coalesce(tv.nomalum, false) <> (d0.nds = 'nomalum') as chetda
    from d0 left join tanlov tv on tv.kalit = d0.kalit
), d2 as materialized (
  select d1.id, d1.sana, d1.kun, d1.oy, d1.nomi, d1.birligi, d1.kalit, d1.miqdor, case when d1.chetda then null else d1.narx end as narx,
         case when d1.chetda then null else d1.narx::float8 end as nf, d1.nds, d1.ishonch, d1.taminotchi, d1.tk, d1.obyekt_id, d1.hujjat, d1.narxsiz_edi, d1.chetda
    from d1
), oyt as materialized (
  select distinct d2.kalit, d2.oy, d2.tk from d2 where d2.kalit is not null and d2.narx is not null and d2.tk is not null
), oyasos as materialized (
  -- Shu oyda BOSHQA ta'minotchilar bergan narx medianasi.
  select o.kalit, o.oy, o.tk, public._t2_narx_nazorat_mediana_v1(array_agg(y.nf order by y.nf)) as asos
    from oyt o join d2 y on y.kalit = o.kalit and y.oy = o.oy and y.tk <> o.tk and y.narx is not null group by o.kalit, o.oy, o.tk
), r as materialized (
  select d2.*, a.asos, public._t2_narx_nazorat_ortiqcha_v1(d2.narx, a.asos, d2.miqdor) as ortiqcha,
         case when d2.narx is not null and d2.miqdor > 0 then public._t2_pul_yaxlit_v1(d2.narx * d2.miqdor) end as summa,
         row_number() over (partition by d2.kalit order by d2.kun, d2.id) as ord
    from d2 left join oyasos a on d2.narx is not null and a.kalit = d2.kalit and a.oy = d2.oy and a.tk = d2.tk where d2.kalit is not null
), h as materialized (
  select r.*, row_number() over (partition by r.kalit order by r.ord) as hn, count(*) over (partition by r.kalit) as hc from r where r.narx is not null
), l as materialized (select h.* from h where h.hn = h.hc
), p as materialized (
  select h.kalit, h.ord, h.oy, h.tk, h.nf, h.taminotchi from h join l on l.kalit = h.kalit
   where h.sana collate "C" > public._t2_narx_nazorat_yil_oldin_v1(l.sana)
), pm as (
  select p.kalit, count(*) as soni, public._t2_narx_nazorat_mediana_v1(array_agg(p.nf order by p.nf)) as med from p group by p.kalit
), arzon as (
  select distinct on (p.kalit) p.kalit, p.nf, p.taminotchi from p join l on l.kalit = p.kalit and l.oy = p.oy and p.tk <> l.tk order by p.kalit, p.nf, p.ord
), osoy as (
  select p.kalit, p.tk, p.oy, public._t2_narx_nazorat_mediana_v1(array_agg(p.nf order by p.nf)) as med from p where p.tk is not null group by p.kalit, p.tk, p.oy
), os as (
  select x.kalit, x.tk, public._t2_narx_nazorat_foiz_v1((array_agg(x.med order by x.oy collate "C" desc))[1], (array_agg(x.med order by x.oy collate "C"))[1]) as osish
    from osoy x group by x.kalit, x.tk having count(*) >= 2
), osj as (
  select os.kalit, count(*) as soni, bool_and(os.osish >= 5) as hammasi, public._t2_narx_nazorat_mediana_v1(array_agg(os.osish order by os.osish)) as med from os group by os.kalit
), oldingi as (
  select h.kalit, count(*) as soni from h where h.hn < h.hc and public._t2_narx_nazorat_foiz_v1(h.nf, h.asos) >= 15 group by h.kalit
), sm as materialized (
  select s.kalit, public._t2_narx_nazorat_mediana_v1(array_agg(s.narx order by s.narx)) as smeta
    from public._t2_narx_nazorat_smeta_v1(case when p_smetali and exists (select 1 from k0 where k0.narx is not null) then p_kompaniya_id end, p_obyekt_id, p_bugun) s group by s.kalit
), hm as (
  select h.kalit, count(*) as soni, min(h.nf) as kam, max(h.nf) as kop, public._t2_narx_nazorat_mediana_v1(array_agg(h.nf order by h.nf)) as med from h group by h.kalit
), f as materialized (
  select l.kalit, l.nf, l.hc, pm.soni >= 3 as mbor, public._t2_narx_nazorat_foiz_v1(l.nf, l.asos) as d_oy, m.med,
         public._t2_narx_nazorat_foiz_v1(l.nf, m.med) as d_med, public._t2_narx_nazorat_foiz_v1(l.nf, sm.smeta) as d_sm, coalesce(o.soni, 0) as oldingi,
         coalesce(osj.soni >= 2 and osj.hammasi, false) as bozor, osj.med as bozor_foiz, osj.soni as bozor_soni, arzon.nf as arzon, arzon.taminotchi as arzon_nom
    from l join pm on pm.kalit = l.kalit
    left join h oh on oh.kalit = l.kalit and oh.hn = l.hc - 1
    cross join lateral (select case when pm.soni >= 3 then pm.med else oh.nf end as med) m
    left join sm on sm.kalit = l.kalit left join oldingi o on o.kalit = l.kalit left join osj on osj.kalit = l.kalit left join arzon on arzon.kalit = l.kalit
   where l.hc >= 2
), g as materialized (
  select f.*, case when f.d_med < 15 then null when f.d_oy >= 5 then case when f.mbor then 'MEDIANA' else 'OLDINGI_KIRIM' end
                   when f.bozor then 'BOZOR' when f.d_oy is not null then 'BOSHQALAR_HAM' when not f.mbor then 'OLDINGI_KIRIM' else 'MEDIANA_YOLGIZ' end as mkod from f
), xl as materialized (
  select g.kalit,
         case when coalesce(g.d_oy >= 15, false) or (g.mkod = 'MEDIANA_YOLGIZ' and g.d_med >= 30) then 'shubhali'
              when coalesce(g.d_oy >= 5, false) or (g.d_oy is null and g.mkod in ('OLDINGI_KIRIM', 'MEDIANA_YOLGIZ')) or g.oldingi > 0 or coalesce(g.d_sm >= 15, false) then 'kuzatuv'
              else 'normal' end as daraja,
         case when g.d_oy >= 5 then jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('kod', 'OY_BOSHQA', 'foiz', g.d_oy, 'narx', g.arzon, 'nom', g.arzon_nom))) else '[]'::jsonb end
         || case when g.mkod in ('MEDIANA', 'OLDINGI_KIRIM', 'MEDIANA_YOLGIZ') then jsonb_build_array(jsonb_build_object('kod', g.mkod, 'foiz', g.d_med)) else '[]'::jsonb end
         || case when g.nf >= g.med * 5 then jsonb_build_array(jsonb_build_object('kod', 'XATO', 'soni', floor(g.nf / g.med + 0.5))) else '[]'::jsonb end
         || case when g.oldingi > 0 then jsonb_build_array(jsonb_build_object('kod', 'OLDINGI', 'soni', g.oldingi, 'foiz', 15)) else '[]'::jsonb end
         || case when g.d_sm >= 15 then jsonb_build_array(jsonb_build_object('kod', 'SMETA', 'foiz', g.d_sm)) else '[]'::jsonb end
         || case g.mkod when 'BOZOR' then jsonb_build_array(jsonb_build_object('kod', 'BOZOR', 'foiz', g.bozor_foiz, 'soni', g.bozor_soni))
                        when 'BOSHQALAR_HAM' then jsonb_build_array(jsonb_build_object('kod', 'BOSHQALAR_HAM', 'foiz', g.d_med)) else '[]'::jsonb end as sabablar,
         g.d_med from g
), nom as materialized (
  select distinct on (x.kalit) x.kalit, x.nomi from (select r.kalit, r.nomi, count(*) as c from r group by r.kalit, r.nomi) x
   order by x.kalit, x.c desc, x.nomi collate public.t2_narx_tartib
), m0 as materialized (
  select r.kalit, count(*) as kirim_soni, min(r.id) as min_id, count(distinct r.tk) as taminotchi_soni, bool_or(r.tk is null) as tksiz, min(r.tk) as bitta_tk,
         sum(r.summa) as summa, sum(r.ortiqcha) as ortiqcha, count(r.ortiqcha) as solishtirilgan, (array_agg(r.birligi order by r.ord desc))[1] as birligi,
         sum(case when xl.daraja is null then null else coalesce(r.ortiqcha,
           case when xl.daraja = 'normal' or r.asos is not null then null else public._t2_narx_nazorat_ortiqcha_v1(r.narx, hm.med, r.miqdor) end) end) as xavf
    from r left join xl on xl.kalit = r.kalit left join hm on hm.kalit = r.kalit group by r.kalit
), m as materialized (
  select m0.*, nom.nomi, coalesce(xl.daraja, 'kam') as daraja, coalesce(hm.soni, 0) as narxli_soni, hm.kam, hm.kop, hm.med, sm.smeta,
         case when xl.kalit is null then jsonb_build_array(jsonb_build_object('kod', 'KAM', 'soni', coalesce(hm.soni, 0)))
              when xl.sabablar = '[]'::jsonb then jsonb_build_array(jsonb_build_object('kod', 'ODATDA', 'foiz', xl.d_med)) else xl.sabablar end as sabablar,
         row_number() over (order by coalesce(m0.xavf, -1) desc, case coalesce(xl.daraja, 'kam') when 'shubhali' then 0 when 'kuzatuv' then 1 when 'normal' then 2 else 3 end,
                            coalesce(m0.summa, -1) desc, m0.kirim_soni desc, nom.nomi collate public.t2_narx_tartib, m0.min_id) as rn
    from m0 join nom on nom.kalit = m0.kalit left join xl on xl.kalit = m0.kalit left join hm on hm.kalit = m0.kalit left join sm on sm.kalit = m0.kalit
), kj as (
  select r.kalit, r.ord, r.id, r.narx, jsonb_build_object('id', r.id, 'sana', r.sana, 'nomi', r.nomi, 'birligi', r.birligi, 'miqdor', r.miqdor::float8, 'narx', r.nf, 'taminotchi', r.taminotchi,
         'obyektId', r.obyekt_id, 'hujjat', r.hujjat, 'nds', r.nds, 'ishonch', r.ishonch, 'asos', r.asos, 'ortiqcha', r.ortiqcha) as j from r
), mj as (
  select m.rn, m.kalit, jsonb_build_object('kalit', m.kalit, 'nomi', m.nomi, 'birligi', m.birligi, 'kirimSoni', m.kirim_soni, 'narxliSoni', m.narxli_soni, 'taminotchiSoni', m.taminotchi_soni,
         'oxirgi', (select jsonb_build_object('sana', l.sana, 'narx', l.nf, 'taminotchi', l.taminotchi) from l where l.kalit = m.kalit),
         'min', m.kam, 'mediana', m.med, 'max', m.kop, 'smeta', m.smeta, 'smetaFarq', public._t2_narx_nazorat_foiz_v1((select l.nf from l where l.kalit = m.kalit), m.smeta),
         'summa', m.summa, 'ortiqcha', m.ortiqcha, 'solishtirilgan', m.solishtirilgan, 'xavf', m.xavf, 'xulosa', jsonb_build_object('daraja', m.daraja, 'sabablar', m.sabablar)) as j
    from m
), tq as (
  select r.tk, m.rn, r.ord, r.taminotchi, r.summa, r.ortiqcha, r.kalit, case when r.asos is null then null else public._t2_narx_nazorat_foiz_v1(r.nf, r.asos) end as farq
    from r join m on m.kalit = r.kalit where r.tk is not null and p_kalit is null
), t0 as (
  select tq.tk, count(*) as kirim_soni, (array_agg(tq.taminotchi order by tq.rn, tq.ord))[1] as nom, sum(tq.summa) as summa, count(tq.farq) as solish, count(*) filter (where tq.farq > 0) as qimmat,
         sum(tq.farq order by tq.rn, tq.ord) / nullif(count(tq.farq), 0) as farq, sum(tq.ortiqcha) as ortiqcha, min(tq.rn * 1000000000 + tq.ord) as birinchi
    from tq group by tq.tk
), tosoy as (
  select h.kalit, h.tk, h.oy, public._t2_narx_nazorat_mediana_v1(array_agg(h.nf order by h.nf)) as med from h where h.tk is not null and p_kalit is null group by h.kalit, h.tk, h.oy
), tos as (
  select x.tk, public._t2_narx_nazorat_foiz_v1((array_agg(x.med order by x.oy collate "C" desc))[1], (array_agg(x.med order by x.oy collate "C"))[1]) as osish
    from tosoy x group by x.kalit, x.tk having count(*) >= 2
), ttr as (select tos.tk, public._t2_narx_nazorat_mediana_v1(array_agg(tos.osish order by tos.osish)) as trend from tos group by tos.tk
), tya as (
  select m.bitta_tk as tk, jsonb_agg(jsonb_build_object('kalit', m.kalit, 'nomi', m.nomi, 'birligi', m.birligi) order by m.rn) as j from m
   where m.taminotchi_soni = 1 and not m.tksiz group by m.bitta_tk
), jm as (
  select sum(m.summa) as summa, sum(m.ortiqcha) as ortiqcha, coalesce(sum(m.solishtirilgan), 0) as solish, count(*) as soni, coalesce(sum(m.kirim_soni), 0) as kirim from m
), tj as (
  select row_number() over (order by coalesce(t0.ortiqcha, -1) desc, coalesce(t0.summa, -1) desc, t0.kirim_soni desc, t0.birinchi) as rn,
         jsonb_build_object('kalit', t0.tk, 'nom', t0.nom, 'kirimSoni', t0.kirim_soni, 'summa', t0.summa, 'ulush', case when jm.summa <> 0 then (t0.summa::float8 / jm.summa::float8) * 100 end,
           'solishtirilgan', t0.solish, 'qimmatSoni', t0.qimmat, 'ortachaFarq', t0.farq, 'ortiqcha', t0.ortiqcha, 'yagona', coalesce(tya.j, '[]'::jsonb), 'trend', ttr.trend,
           'xulosa', case when t0.solish < 3 or t0.farq is null then '{"daraja":"kam","kod":"SOLISHTIRIB_BOLMAYDI"}'::jsonb
                          when t0.farq >= 10 and t0.qimmat * 2 > t0.solish then '{"daraja":"shubhali","kod":"MUNTAZAM_QIMMAT"}'::jsonb
                          when t0.farq >= 5 then '{"daraja":"kuzatuv","kod":"BIROZ_QIMMAT"}'::jsonb
                          when t0.farq <= -5 then '{"daraja":"normal","kod":"ARZON"}'::jsonb else '{"daraja":"normal","kod":"ODATDA"}'::jsonb end) as j
    from t0 cross join jm left join tya on tya.tk = t0.tk left join ttr on ttr.tk = t0.tk
), kz as materialized (
  select * from public._t2_narx_nazorat_kuzatuv_v1(case when p_narxli then p_kompaniya_id end)
), ns as (
  -- «Nega narx yo'q?»: har kirim bitta sababda.
  select d1.kalit, d1.kun, count(*) as c from d1 where d1.narxsiz_edi and p_kalit is null group by d1.kalit, d1.kun
), nsk as (
  select ns.kalit, ns.kun, ns.kalit as izla from ns where ns.kalit is not null
  union all select ns.kalit, ns.kun, j.manba from ns join public._t2_narx_nazorat_juft_v1(p_kompaniya_id) j on j.kirim = ns.kalit
), nsb as (
  select nsk.kalit, nsk.kun, bool_or(abs(kz.kun - nsk.kun) <= 92) as yaqin from nsk join kz on kz.kalit = nsk.izla group by nsk.kalit, nsk.kun
), sb as (
  select jsonb_build_object('nomsiz', coalesce(sum(ns.c) filter (where ns.kalit is null), 0), 'nomTopilmadi', coalesce(sum(ns.c) filter (where ns.kalit is not null and nsb.kalit is null), 0),
           'yozilmagan', coalesce(sum(ns.c) filter (where nsb.yaqin), 0), 'sanaUzoq', coalesce(sum(ns.c) filter (where not nsb.yaqin), 0)) as j
    from ns left join nsb on nsb.kalit = ns.kalit and nsb.kun = ns.kun
), oyl as (
  select h.oy, min(h.nf) as kam, max(h.nf) as kop, public._t2_narx_nazorat_mediana_v1(array_agg(h.nf order by h.nf)) as med, count(*) as soni,
         (select coalesce(jsonb_object_agg(o.tk, o.med), '{}'::jsonb) from (
            select y.tk, public._t2_narx_nazorat_mediana_v1(array_agg(y.nf order by y.nf)) as med from h y where y.oy = h.oy and y.tk is not null group by y.tk) o) as tm
    from h where p_kalit is not null group by h.oy
), tg as (
  select h.oy, 1 as tn, 'taminotchi' as tur, (array_agg(h.taminotchi order by h.ord))[1] as nom, public._t2_narx_nazorat_mediana_v1(array_agg(h.nf order by h.nf)) as med, min(h.ord) as bosh
    from h where p_kalit is not null and h.tk is not null group by h.oy, h.tk
  union all
  select h.oy, 2, 'obyekt', coalesce(h.obyekt_id, 0)::text, public._t2_narx_nazorat_mediana_v1(array_agg(h.nf order by h.nf)), min(h.ord)
    from h where p_kalit is not null group by h.oy, coalesce(h.obyekt_id, 0)
), tr as (
  select tg.oy, tg.tn, tg.tur, (array_agg(tg.nom order by tg.med, tg.bosh))[1] as arzon, min(tg.med) as arzon_narx, (array_agg(tg.nom order by tg.med desc, tg.bosh desc))[1] as qimmat, max(tg.med) as qimmat_narx
    from tg group by tg.oy, tg.tn, tg.tur having count(*) >= 2 and min(tg.med) <> max(tg.med)
), tort as (
  select l.nf as kirim, l.kun as kirim_kun, l.sana as kirim_sana, l.taminotchi as kirim_t, fk.nf as faktura, fk.kun as faktura_kun, fk.sana as faktura_sana, fk.taminotchi as faktura_t, m.smeta,
         kt.narx as katalog, kt.chorak, kt.soni as katalog_soni
    from m left join l on l.kalit = m.kalit
    left join lateral (select kz.nf, kz.kun, kz.sana, kz.taminotchi from kz where not kz.kirim and kz.kalit = p_kalit and (l.kalit is null or kz.nds = l.nds) order by kz.kun desc, kz.id desc limit 1) fk on true
    left join lateral (select z.chorak, public._t2_narx_nazorat_mediana_v1(array_agg(z.narx order by z.narx)) as narx, count(*) as soni
                         from public._t2_narx_nazorat_katalog_v1(case when p_narxli then p_kompaniya_id end, p_kalit, p_katalog) z group by z.chorak order by z.chorak collate "C" desc limit 1) kt on true
   where p_kalit is not null
), tx as (
  select tort.*, coalesce(tort.kirim, tort.faktura) as haqiqiy,
         case when abs(tort.faktura_kun - tort.kirim_kun) <= 92 then public._t2_narx_nazorat_foiz_v1(tort.kirim, tort.faktura) end as d_f,
         public._t2_narx_nazorat_foiz_v1(tort.smeta, coalesce(tort.kirim, tort.faktura)) as d_s, public._t2_narx_nazorat_foiz_v1(tort.katalog, coalesce(tort.kirim, tort.faktura)) as d_k from tort
), txx as (
  select tx.*, case when abs(tx.d_f) >= 5 then jsonb_build_array(jsonb_build_object('kod', case when tx.d_f > 0 then 'KIRIM_YUQORI' else 'FAKTURA_YUQORI' end, 'foiz', abs(tx.d_f))) else '[]'::jsonb end
      || case when abs(tx.d_s) >= 5 then jsonb_build_array(jsonb_build_object('kod', case when tx.d_s > 0 then 'SMETA_YUQORI' else 'SMETA_PAST' end, 'foiz', abs(tx.d_s))) else '[]'::jsonb end
      || case when abs(tx.d_k) >= 5 then jsonb_build_array(jsonb_build_object('kod', case when tx.d_k > 0 then 'KATALOG_YUQORI' else 'KATALOG_PAST' end, 'foiz', abs(tx.d_k))) else '[]'::jsonb end as xs from tx
)
select case when p_kalit is not null then (
    select mj.j || jsonb_build_object(
        'kirimlar', (select coalesce(jsonb_agg(z.j order by z.ord desc), '[]'::jsonb) from (select kj.j, kj.ord from kj order by kj.ord desc limit 200) z),
        'taminotchilar', (select coalesce(jsonb_agg(jsonb_build_object('kalit', z.tk, 'nom', z.nom, 'soni', z.c) order by z.c desc, z.nom collate public.t2_narx_tartib, z.bosh), '[]'::jsonb)
                            from (select r.tk, (array_agg(r.taminotchi order by r.ord))[1] as nom, count(*) as c, min(r.ord) as bosh from r where r.tk is not null group by r.tk) z),
        'oylik', (select coalesce(jsonb_agg(jsonb_build_object('oy', oyl.oy, 'min', oyl.kam, 'max', oyl.kop, 'mediana', oyl.med, 'soni', oyl.soni, 'taminotchi', oyl.tm) order by oyl.oy collate "C"), '[]'::jsonb) from oyl),
        'tarqoqlik', (select coalesce(jsonb_agg(jsonb_build_object('oy', tr.oy, 'tur', tr.tur, 'arzon', tr.arzon, 'arzonNarx', tr.arzon_narx, 'qimmat', tr.qimmat, 'qimmatNarx', tr.qimmat_narx,
                        'foiz', public._t2_narx_nazorat_foiz_v1(tr.qimmat_narx, tr.arzon_narx)) order by tr.oy collate "C" desc, tr.tn), '[]'::jsonb) from tr),
        'tort', jsonb_build_object('smeta', txx.smeta, 'katalog', case when txx.chorak is not null then jsonb_build_object('narx', txx.katalog, 'chorak', txx.chorak, 'soni', txx.katalog_soni) end,
                  'faktura', case when txx.faktura is not null then jsonb_build_object('narx', txx.faktura, 'sana', txx.faktura_sana, 'taminotchi', txx.faktura_t) end,
                  'kirim', case when txx.kirim is not null then jsonb_build_object('narx', txx.kirim, 'sana', txx.kirim_sana, 'taminotchi', txx.kirim_t) end),
        'tortXulosa', case when txx.haqiqiy is null then '[{"kod":"NARX_YOQ"}]'::jsonb when txx.xs = '[]'::jsonb then '[{"kod":"MOS"}]'::jsonb else txx.xs end)
      from mj, txx)
  else jsonb_build_object(
    'materiallar', (select coalesce(jsonb_agg(mj.j order by mj.rn), '[]'::jsonb) from mj where p_limit is null or mj.rn <= p_limit),
    'taminotchilar', (select coalesce(jsonb_agg(tj.j order by tj.rn), '[]'::jsonb) from tj where p_limit is null or tj.rn <= p_limit),
    'materialSoni', jm.soni, 'taminotchiSoni', (select count(*) from t0),
    'darajalar', (select jsonb_build_object('shubhali', count(*) filter (where m.daraja = 'shubhali'), 'kuzatuv', count(*) filter (where m.daraja = 'kuzatuv'),
                    'normal', count(*) filter (where m.daraja = 'normal'), 'kam', count(*) filter (where m.daraja = 'kam')) from m),
    'kirimSoni', (select count(*) from d2), 'narxliSoni', (select count(*) from d2 where d2.narx is not null), 'tashlangan', (select count(*) from d2) - jm.kirim,
    'chetda', (select count(*) from d2 where d2.chetda), 'nomalum', (select count(*) from d2 where d2.narx is not null and d2.nds = 'nomalum'),
    'taxminiy', (select count(*) from d2 where d2.narx is not null and d2.ishonch = 'taxminiy'),
    'ortiqcha', jsonb_build_object('summa', case when jm.solish >= 5 then jm.ortiqcha end, 'solishtirilgan', jm.solish, 'kerak', 5),
    'jamiSumma', jm.summa, 'sabab', (select sb.j from sb)) end
  from jm
$fn$;

-- 4. F-2: arzon / qimmat yopish ------------------------------------------------------------------------------------------------------------
-- p_qatorlar: [{ref, nomi, birligi, hajm, narx, gacha: 'YYYY-MM-31', obyektId, akt}]. Haqiqiy narx: gacha bo'lgan 12 oydagi oxirgi kirim, bo'lmasa faktura.
-- Bir obyekt + akt + material + narx — bitta satr (storno o'z plyusini yopadi). Akt hajmi, narxi va summasiga TEGMAYDI.
create or replace function public._t2_narx_nazorat_yopish_v1(p_kompaniya_id bigint, p_qatorlar jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
with q as materialized (
  select e.n, (e.v->>'ref')::bigint as ref, e.v->>'nomi' as nomi, e.v->>'birligi' as birligi, (e.v->>'hajm')::numeric as hajm, (e.v->>'narx')::numeric as narx, e.v->>'gacha' as gacha,
         (e.v->>'obyektId')::bigint as obyekt_id, e.v->>'akt' as akt
    from jsonb_array_elements(p_qatorlar) with ordinality e(v, n)
), lg as materialized (
  -- Kompaniya lug'ati: saytdagi o'qish bilan bir xil tartib va chegara.
  select z.ibora_kalit, z.kanonik, coalesce(public._t2_narx_nazorat_birlik_v1(z.birlik), '') as kod
    from (select x.ibora_kalit, x.kanonik, x.birlik from public.t2_ombor_lugat x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' and x.tur = 'material'
           order by x.tur, x.kanonik, x.ibora limit 1000) z
), nm as materialized (
  select d.nomi, d.birligi, coalesce(public._t2_narx_nazorat_kalit_v1(lg.kanonik, d.birligi), public._t2_narx_nazorat_kalit_v1(d.nomi, d.birligi)) as kalit
    from (select distinct q.nomi, q.birligi from q) d
    left join lg on lg.ibora_kalit = left(public._t2_narx_nazorat_lugat_kalit_v1(d.nomi), 200) and lg.kod in ('', coalesce(public._t2_narx_nazorat_birlik_v1(d.birligi), ''))
), x as materialized (
  select q.*, nm.kalit from q left join nm on nm.nomi is not distinct from q.nomi and nm.birligi is not distinct from q.birligi
), kz as materialized (
  select * from public._t2_narx_nazorat_kuzatuv_v1(p_kompaniya_id)
), re as materialized (
  select distinct on (d.kalit, d.gacha) d.kalit, d.gacha, kz.narx, kz.nf, kz.sana, kz.taminotchi, kz.kirim, kz.nds, kz.ishonch, kz.hujjat
    from (select distinct x.kalit, x.gacha from x where x.kalit is not null and x.narx > 0 and x.hajm <> 0) d
    join kz on kz.kalit = d.kalit and kz.sana collate "C" <= d.gacha and kz.sana collate "C" > public._t2_narx_nazorat_yil_oldin_v1(d.gacha)
   order by d.kalit, d.gacha, kz.kirim desc, kz.kun desc, kz.id desc
), s as materialized (
  select x.*, re.nf as real_f, re.sana, re.taminotchi, re.kirim, re.nds, re.ishonch, re.hujjat, public._t2_pul_yaxlit_v1((re.narx - x.narx) * x.hajm) as zarar,
         coalesce(x.obyekt_id::text, '') || '|' || coalesce(x.akt, '') || '|' || x.kalit || '|' || x.narx::float8 || '|' || re.nf as guruh
    from x join re on re.kalit = x.kalit and re.gacha = x.gacha where x.narx > 0 and x.hajm <> 0
), gr as (
  select s.guruh, min(s.n) as n, sum(s.zarar) as zarar, count(*) as c, sum(s.hajm::float8 order by s.n) as hajm from s group by s.guruh
), y as materialized (
  select gr.n, gr.zarar, public._t2_narx_nazorat_foiz_v1(s.narx::float8, s.real_f) as foiz,
         jsonb_build_object('kalit', gr.guruh, 'ref', s.ref, 'nomi', s.nomi, 'birligi', s.birligi, 'hajm', case when gr.c = 1 then s.hajm::float8 else floor(gr.hajm * 1e6 + 0.5) / 1e6 end, 'narx', s.narx::float8,
           'real', jsonb_build_object('narx', s.real_f, 'sana', s.sana, 'taminotchi', s.taminotchi, 'manba', case when s.kirim then 'kirim' else 'faktura' end, 'nds', s.nds, 'ishonch', s.ishonch, 'hujjat', s.hujjat),
           'foiz', public._t2_narx_nazorat_foiz_v1(s.narx::float8, s.real_f), 'zarar', gr.zarar, 'obyektId', s.obyekt_id, 'akt', s.akt) as j
    from gr join s on s.n = gr.n
), z as (select count(*) as c from s)
select jsonb_build_object('ok', true, 'narxBor', exists (select 1 from kz), 'tekshirildi', z.c, 'nomalum', (select count(*) from q) - z.c,
    'arzon', coalesce((select jsonb_agg(y.j order by y.zarar desc, y.n) from y where y.zarar > 0 and abs(y.foiz) >= 5), '[]'::jsonb),
    'qimmat', coalesce((select jsonb_agg(y.j order by y.zarar, y.n) from y where y.zarar < 0 and abs(y.foiz) >= 5), '[]'::jsonb),
    'zarar', case when z.c > 0 then coalesce((select sum(y.zarar) from y where y.zarar > 0 and abs(y.foiz) >= 5), 0) end,
    'foyda', case when z.c > 0 then coalesce((select -sum(y.zarar) from y where y.zarar < 0 and abs(y.foiz) >= 5), 0) end)
  from z
$fn$;

-- Material yoki uskuna qatori (ish haqi va mashina emas).
create or replace function public._t2_narx_nazorat_materialmi_v1(p_tur text, p_kat text)
returns boolean language sql immutable parallel safe set search_path = public, pg_temp as $$
  select coalesce(p_tur in ('mat', 'ob') or (p_tur = 'rs' and upper(public._t2_narx_nazorat_toza_v1(p_kat)) in ('МАТ', 'ОБ')), false)
$$;

-- Akt qatorlari (aktdagi hajm va narx bilan). p_akt_id null — kompaniyaning hamma tasdiqlangan F-2 lari.
-- versiya: tarix — akt eski smeta versiyasiga bog'langan bo'lishi mumkin, qator nomi versiyadan qat'i nazar id bo'yicha olinadi.
create or replace function public._t2_narx_nazorat_akt_qator_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_akt_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('ref', z.qator_id, 'nomi', z.nom, 'birligi', z.birlik, 'hajm', z.hajm, 'narx', z.narx, 'gacha', z.gacha, 'obyektId', z.obyekt_id, 'akt', z.akt)
                            order by z.bolak, z.id), '[]'::jsonb)
    from (
      select aq.id, aq.qator_id, qa.nom, qa.birlik, coalesce(aq.certified_quantity, aq.hajm) as hajm,
             case when aq.certified_unit_price > 0 then aq.certified_unit_price when aq.narx > 0 then aq.narx end as narx,
             to_char(coalesce(a.oy, a.sana), 'YYYY-MM') || '-31' as gacha, a.obyekt_id,
             case when p_akt_id is null then coalesce(a.raqam, a.id::text) else aq.qator_id::text end as akt, a.bolak
        from (select t.id, t.obyekt_id, t.raqam, t.oy, t.sana, (row_number() over (order by t.id) - 1) / 100 as bolak from public.t2_akt t
               where t.kompaniya_id = p_kompaniya_id and t.tur = 'f2' and (case when p_akt_id is null then t.holat = 'tasdiqlangan' else t.id = p_akt_id end)) a
        join public.t2_akt_qator aq on aq.akt_id = a.id
        join public.t2_qator qa on qa.id = aq.qator_id and qa.kompaniya_id = p_kompaniya_id   -- versiya: tarix
       where public._t2_narx_nazorat_materialmi_v1(qa.tur, qa.kat) and coalesce(qa.nom, '') <> '' and (p_obyekt_id is null or a.obyekt_id = p_obyekt_id)
    ) z where z.hajm <> 0 and z.gacha is not null and (p_akt_id is null or z.narx is not null)
$$;

-- 5. Kesh izi: faqat shu hisobga kiradigan manbalar (xmin/ctid — har o'zgarishda yangi) + hisob kodi. ----------------------------------------
create or replace function public._t2_narx_nazorat_versiya_v1(p_kompaniya_id bigint, p_akt boolean default false)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v text; v_juft text := '';
begin
  if to_regclass('public.t2_narx_nom_juft') is not null then
    execute 'select count(*) || '':'' || coalesce(sum(hashtextextended(t.id || '':'' || t.xmin || t.ctid, 0)::numeric), 0) from public.t2_narx_nom_juft t where t.kompaniya_id = $1' into v_juft using p_kompaniya_id;
  end if;
  select concat_ws('|',
    (select md5(string_agg(p.proname || md5(p.prosrc), ',' order by p.proname, p.oid::regprocedure::text)) from pg_proc p where p.pronamespace = 'public'::regnamespace
       and (p.proname like '\_t2\_narx\_nazorat\_%' or p.proname in ('t2_ombor_kalit_v1', 't2_ombor_birlik_v1', '_t2_pul_yaxlit_v1'))),
    (now() at time zone 'Asia/Tashkent')::date,
    (select count(*) || ':' || coalesce(sum(hashtextextended(t.id || ':' || t.xmin || t.ctid, 0)::numeric), 0) from public.t2_sklad_harakat t
      where t.kompaniya_id = p_kompaniya_id and (t.operatsiya = 'prixod' or t.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1'))),
    (select count(*) || ':' || coalesce(sum(hashtextextended(t.id || ':' || t.xmin || t.ctid, 0)::numeric), 0) from public.t2_narx_kuzatuv t where t.kompaniya_id = p_kompaniya_id),
    v_juft) into v;
  if p_akt then
    v := v || '|' || (select count(*) || ':' || coalesce(sum(hashtextextended(t.id || ':' || t.xmin || t.ctid, 0)::numeric), 0) from public.t2_ombor_lugat t where t.kompaniya_id = p_kompaniya_id)
      || '|' || (select count(*) || ':' || coalesce(sum(hashtextextended(t.id || ':' || t.xmin || t.ctid, 0)::numeric), 0) from public.t2_akt t where t.kompaniya_id = p_kompaniya_id and t.tur = 'f2')
      || '|' || (select coalesce(sum(hashtextextended(o.id || ':' || coalesce(j.id, 0), 0)::numeric), 0) from public.t2_obyekt o
                  left join lateral (select max(z.id) as id from public.t2_obyekt_jurnal z where z.obyekt_id = o.id) j on true where o.kompaniya_id = p_kompaniya_id);
  else
    v := v || '|' || (select count(*) || ':' || coalesce(sum(hashtextextended(o.id || ':' || o.xmin || o.ctid || coalesce(nk.hisoblandi::text, ''), 0)::numeric), 0) from public.t2_obyekt o
                  left join public.t2_obyekt_narx_kesh nk on nk.obyekt_id = o.id and nk.hisob_sana = (now() at time zone 'Asia/Tashkent')::date where o.kompaniya_id = p_kompaniya_id)
      || '|' || (select count(*) || ':' || coalesce(sum(hashtextextended(t.id || ':' || t.xmin || t.ctid, 0)::numeric), 0) from public.t2_narx_manba t where t.kompaniya_id = p_kompaniya_id and t.tur = 'katalog');
  end if;
  return md5(v);
end $$;

-- 6. O'qish (keshli). Ruxsat keshdan oldin. --------------------------------------------------------------------------------------------------
create or replace function public._t2_narx_nazorat_ruxsat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_kerak text[])
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_p text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  foreach v_p in array p_kerak loop perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, v_p); end loop;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    raise exception 'OBYEKT_NOT_FOUND' using errcode = '42501';
  end if;
end $$;

-- Ta'minot nazorati xulosasi. p_davr: '3' | '6' | '12' | 'hammasi'. p_limit — ro'yxatlar uzunligi (telefon uchun); jami sonlar har doim to'liq.
create or replace function public.t2_kesh_pul_taminot_v1(p_kompaniya_id bigint, p_actor_id bigint, p_davr text default '12', p_obyekt_id bigint default null, p_limit integer default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_narx boolean; v_smeta boolean; v_k text; v_ver text; v_r jsonb; v_t0 timestamptz; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_dan text;
begin
  perform public._t2_narx_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, array['document.read']);
  if p_davr is null or p_davr not in ('3', '6', '12', 'hammasi') or p_limit < 1 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  v_narx := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'narx.read');
  v_smeta := v_narx and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'smeta.read') and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  v_k := concat_ws('|', 'k=' || p_kompaniya_id, p_davr, coalesce(p_obyekt_id, 0), coalesce(p_limit, 0), v_narx::integer, v_smeta::integer);
  v_ver := public._t2_narx_nazorat_versiya_v1(p_kompaniya_id);
  v_r := public._t2_kesh_ol('narx_taminot', 0, v_k, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_dan := case when p_davr <> 'hammasi' then to_char(date_trunc('month', v_bugun) - make_interval(months => p_davr::integer - 1), 'YYYY-MM-DD') end;
  v_r := jsonb_build_object('ok', true, 'narxRuxsat', v_narx, 'davr', p_davr, 'obyektId', p_obyekt_id)
    || public._t2_narx_nazorat_hisob_v1(p_kompaniya_id, v_dan, p_obyekt_id, v_narx, v_smeta, v_bugun, null, null, p_limit);
  perform public._t2_kesh_yoz('narx_taminot', p_kompaniya_id, 0, v_k, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

-- Bitta material to'liq. p_katalog — sayt platforma katalogidan topgan narxlar [{narx, chorak}] (ixtiyoriy).
create or replace function public.t2_kesh_pul_taminot_material_v1(p_kompaniya_id bigint, p_actor_id bigint, p_kalit text, p_davr text default '12', p_obyekt_id bigint default null, p_katalog jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_narx boolean; v_smeta boolean; v_k text; v_ver text; v_r jsonb; v_t0 timestamptz; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_dan text;
begin
  perform public._t2_narx_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, array['document.read']);
  if coalesce(p_kalit, '') = '' or length(p_kalit) > 1000 or p_davr is null or p_davr not in ('3', '6', '12', 'hammasi') or (p_katalog is not null and jsonb_typeof(p_katalog) <> 'array') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  v_narx := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'narx.read');
  v_smeta := v_narx and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'smeta.read') and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  v_k := concat_ws('|', 'k=' || p_kompaniya_id, p_davr, coalesce(p_obyekt_id, 0), md5(p_kalit), v_narx::integer, v_smeta::integer);
  v_ver := public._t2_narx_nazorat_versiya_v1(p_kompaniya_id) || coalesce(md5(p_katalog::text), '');
  v_r := public._t2_kesh_ol('narx_taminot_material', 0, v_k, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_dan := case when p_davr <> 'hammasi' then to_char(date_trunc('month', v_bugun) - make_interval(months => p_davr::integer - 1), 'YYYY-MM-DD') end;
  v_r := public._t2_narx_nazorat_hisob_v1(p_kompaniya_id, v_dan, p_obyekt_id, v_narx, v_smeta, v_bugun, p_kalit, p_katalog);
  if v_r is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  v_r := jsonb_build_object('ok', true, 'narxRuxsat', v_narx, 'material', v_r);
  perform public._t2_kesh_yoz('narx_taminot_material', p_kompaniya_id, 0, v_k, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

-- Tasdiqlangan F-2 lar: arzon va qimmat yopilgan materiallar.
create or replace function public.t2_kesh_pul_yopilgan_narx_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_k text := concat_ws('|', 'k=' || p_kompaniya_id, coalesce(p_obyekt_id, 0)); v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_narx_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, array['document.read', 'narx.read', 'f2.read', 'smeta.read']);
  v_ver := public._t2_narx_nazorat_versiya_v1(p_kompaniya_id, true);
  v_r := public._t2_kesh_ol('narx_yopilgan', 0, v_k, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public._t2_narx_nazorat_yopish_v1(p_kompaniya_id, public._t2_narx_nazorat_akt_qator_v1(p_kompaniya_id, p_obyekt_id, null));
  perform public._t2_kesh_yoz('narx_yopilgan', p_kompaniya_id, 0, v_k, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

-- F-2 narx signali. Yo p_akt_id (saqlangan akt qatorlari serverda o'qiladi), yo p_oy + p_qatorlar (saytda hali saqlanmagan tahrir: [{ref, nomi, birligi, hajm, narx, tur, kat}]).
create or replace function public.t2_kesh_pul_f2_narx_v1(p_kompaniya_id bigint, p_actor_id bigint, p_akt_id bigint default null, p_oy text default null, p_qatorlar jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_k text; v_ver text; v_r jsonb; v_q jsonb; v_t0 timestamptz;
begin
  perform public._t2_narx_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id, null,
    case when p_akt_id is null then array['document.read', 'narx.read'] else array['document.read', 'narx.read', 'f2.read', 'smeta.read'] end);
  if p_akt_id is null then
    if p_oy is null or p_oy !~ '^\d{4}-\d{2}' or jsonb_typeof(p_qatorlar) is distinct from 'array' or jsonb_array_length(p_qatorlar) > 5000 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
    v_k := 'k=' || p_kompaniya_id || '|' || left(md5(p_qatorlar::text), 1);   -- 16 ta o'rin: tahrir keshni ko'paytirmaydi
    v_ver := public._t2_narx_nazorat_versiya_v1(p_kompaniya_id, true) || md5(p_oy || p_qatorlar::text);
  else
    if not exists (select 1 from public.t2_akt a where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2') then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    v_k := 'k=' || p_kompaniya_id || '|akt=' || p_akt_id;
    v_ver := public._t2_narx_nazorat_versiya_v1(p_kompaniya_id, true);
  end if;
  v_r := public._t2_kesh_ol('narx_f2', 0, v_k, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  if p_akt_id is null then
    select coalesce(jsonb_agg(jsonb_build_object('ref', e.v->'ref', 'nomi', e.v->'nomi', 'birligi', e.v->'birligi', 'hajm', e.v->'hajm', 'narx', e.v->'narx', 'gacha', left(p_oy, 7) || '-31', 'akt', e.v->>'ref') order by e.n), '[]'::jsonb)
      into v_q from jsonb_array_elements(p_qatorlar) with ordinality e(v, n)
     where public._t2_narx_nazorat_materialmi_v1(e.v->>'tur', e.v->>'kat') and (e.v->>'hajm')::numeric <> 0;
  else
    v_q := public._t2_narx_nazorat_akt_qator_v1(p_kompaniya_id, null, p_akt_id);
  end if;
  v_r := public._t2_narx_nazorat_yopish_v1(p_kompaniya_id, v_q);
  perform public._t2_kesh_yoz('narx_f2', p_kompaniya_id, 0, v_k, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

-- 7. Huquqlar va izohlar ---------------------------------------------------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like '\_t2\_narx\_nazorat\_%'
             or p.proname in ('t2_kesh_pul_taminot_v1', 't2_kesh_pul_taminot_material_v1', 't2_kesh_pul_yopilgan_narx_v1', 't2_kesh_pul_f2_narx_v1')) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    execute format('grant execute on function %s to service_role', r.f);
  end loop;
end $$;
revoke all on function public.t2_kesh_pul_taminot_v1(bigint, bigint, text, bigint, integer), public.t2_kesh_pul_taminot_material_v1(bigint, bigint, text, text, bigint, jsonb),
  public.t2_kesh_pul_yopilgan_narx_v1(bigint, bigint, bigint), public.t2_kesh_pul_f2_narx_v1(bigint, bigint, bigint, text, jsonb) from public, anon, authenticated;
grant execute on function public.t2_kesh_pul_taminot_v1(bigint, bigint, text, bigint, integer), public.t2_kesh_pul_taminot_material_v1(bigint, bigint, text, text, bigint, jsonb),
  public.t2_kesh_pul_yopilgan_narx_v1(bigint, bigint, bigint), public.t2_kesh_pul_f2_narx_v1(bigint, bigint, bigint, text, jsonb) to service_role;

comment on function public.t2_kesh_pul_taminot_v1(bigint, bigint, text, bigint, integer) is 'Ta''minot nazorati xulosasi: material, ta''minotchi, ortiqcha to''langan (taxmin), narxsiz kirimlar sababi. Kesh; null = noma''lum; QQS siz.';
comment on function public.t2_kesh_pul_taminot_material_v1(bigint, bigint, text, text, bigint, jsonb) is 'Bitta material: kirimlar, oylar, to''rt narx (smeta, katalog, faktura, kirim). Kesh; QQS siz.';
comment on function public.t2_kesh_pul_yopilgan_narx_v1(bigint, bigint, bigint) is 'Tasdiqlangan F-2 larda haqiqiy narxdan arzon/qimmat yopilgan materiallar. Faqat ko''rsatadi, aktga tegmaydi.';
comment on function public.t2_kesh_pul_f2_narx_v1(bigint, bigint, bigint, text, jsonb) is 'F-2 narx signali: smeta narxi haqiqiy kirim narxidan past materiallar. Hech narsani to''smaydi, akt summasiga tegmaydi.';
comment on function public._t2_narx_nazorat_akt_qator_v1(bigint, bigint, bigint) is 'versiya: tarix. Akt qatorlari id bo''yicha, smeta versiyasidan qat''i nazar.';

commit;
