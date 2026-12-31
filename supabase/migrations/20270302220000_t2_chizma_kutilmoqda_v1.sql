-- 20270302220000 - CHIZMA: PUDRATCHI «BUYURTMACHI TASDIG'I KUTILMOQDA»NI KO'RADI + VARAQ BELGISI BO'YICHA TA'SIR ISHLARI.
-- QO'LLANMAGAN: egasi tasdig'i bilan alohida qo'llanadi. Faqat additiv: ikkita O'QISH funksiyasi va uchta sof matn yordamchisi; jadval/ustun/indeks/yozuv yo'q.
--
-- 1) t2_chizma_kutilmoqda_v1. Ko'rinish qoidasi O'ZGARMAYDI (20270221100000: taqdim yo'q = revizya ham, fayl ham yo'q). Tasdiq kutilayotgan
--    revizyaning faqat VARAQ NOMI, REVIZYA RAQAMI va SANASI beriladi - ro'yxat javobiga aralashmaydi (alohida funksiya), shuning uchun
--    joriy revizya hisobi, bog'lash (t2_chizma_boglash_v1) va fayl yo'li (t2_chizma_fayl_ol_v1) avvalgidek. Kim ko'radi: loyihachi tasdiqdan keyin
--    yetkaziladigan tomon deb tanlagan (kutilgan_aloqalar) faol aloqadagi kompaniya. Fayl, hujjat id, o'zgarish izohi, takliflar, tasdiqlovchi BERILMAYDI.
-- 2) t2_chizma_tasir_belgi_v1. Ta'sir kartasi: shu varaq belgisi (masalan KJ-12) bo'yicha smetadan topilgan ishlar va bajarilgan hajmi. Tizim TAXMIN QILMAYDI:
--    belgi varaqning O'ZIDAN (marka + raqam) serverda olinadi, so'rovchi na belgi, na bo'lim id bera oladi (aks holda begona bo'lim id si bilan butun smeta
--    nomlarini o'qish mumkin edi). Manba faqat (a) nomida belgi aniq turgan smeta bo'limi (qoida lib/loyihachi/varaq-mos.ts bilan bir xil, umumiy
--    namunalar: supabase/tests/varaq-belgi-namunalar.json), bo'limlar ro'yxati faqat obyekt egasining o'ziga (varaqni bog'lash uchun),
--    (b) t2_loyiha_varaq_xarita (PTO eslab qoldirgan varaq -> bo'lim), (c) t2_loyiha_moslik (tasdiqlangan loyiha miqdori -> qator). Narx/summa o'qilmaydi.
--    Ruxsat: obyekt egasining o'zi, yoki obyekt_holat ruxsati berilgan tomon va obyekt egasi shu varaqni olgan bo'lsa (20270302120000 qoidasi);
--    bajarilgan hajm begona tomonga faqat `fakt` ruxsati bilan - aks holda NULL (0 emas) va fakt_ochiq = false.
-- Rollback: *.rollback.sql. Acceptance: *.acceptance.sql.
begin;
set local lock_timeout = '3s';

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_chizma_revizya' and column_name = 'kutilgan_aloqalar')
     or to_regprocedure('public._t2_chizma_revizya_kor(bigint,bigint)') is null then
    raise exception '20270302220000: avval 20270221100000_t2_chizma_ishga_ruxsat_v1 qo''llanishi kerak';
  end if;
  if to_regclass('public.t2_loyiha_varaq_xarita') is null or to_regclass('public.t2_loyiha_moslik') is null then
    raise exception '20270302220000: avval 20261216610000_t2_loyiha_varaq_xarita_v1 qo''llanishi kerak';
  end if;
end $$;

create or replace function public.t2_chizma_kutilmoqda_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_jami integer;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(jsonb_build_object('toplam_id', x.toplam_id, 'bosqich', x.bosqich, 'marka', x.marka, 'varaq', x.varaq, 'nom', x.nom,
           'revizya', x.revizya, 'sana', x.ruxsat_vaqti, 'egasi_nom', x.egasi_nom,
           'obyekt_id', case when x.obyekt_ochiq then x.obyekt_id end,
           'obyekt_nom', case when x.obyekt_ochiq then (select o.nom from public.t2_obyekt o where o.id = x.obyekt_id) end) order by x.marka, x.varaq, x.revizya), '[]'::jsonb),
         coalesce(max(x.jami), 0)
    into v, v_jami
    from (select y.*, count(*) over () as jami from (
      select distinct on (r.id) t.id as toplam_id, t.bosqich, t.marka, t.varaq, t.nom, t.obyekt_id, r.revizya, r.ruxsat_vaqti,
             (select k.nom from public.t2_kompaniya k where k.id = t.kompaniya_id) as egasi_nom,
             -- Obyekt nomi faqat bu kompaniyaga allaqachon ma'lum bo'lsa.
             (exists (select 1 from public.t2_obyekt o where o.id = t.obyekt_id and (o.kompaniya_id = p_kompaniya_id
                        or public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)))
              or public._t2_chizma_oluvchi(p_kompaniya_id, t.id)) as obyekt_ochiq
        from public.t2_tomon_aloqa a
        join public.t2_chizma_toplam t on t.holat = 'faol' and t.kompaniya_id = public._t2_tomon_qarshi(a, p_kompaniya_id)
        join public.t2_chizma_revizya r on r.toplam_id = t.id and r.holat = 'ruxsat' and r.buyurtmachi_aloqa_id is not null and a.id = any (r.kutilgan_aloqalar)
       where a.holat = 'faol' and (a.taklif_kompaniya_id = p_kompaniya_id or a.qabul_kompaniya_id = p_kompaniya_id) and t.kompaniya_id <> p_kompaniya_id
         -- so'rov hozir buyurtmachida (qaytarilgan, rad etilgan yoki almashtirilgan so'rov «kutilmoqda» emas)
         and exists (select 1 from public.t2_tomon_taqdim b where b.aloqa_id = r.buyurtmachi_aloqa_id and b.manba_jadval = 't2_chizma_revizya' and b.manba_id = r.id
                      and b.holat in ('yuborilgan', 'ko_rilmoqda'))
         -- shu yoki undan yuqori revizya menga allaqachon yetgan bo'lsa - ro'yxatda o'zi bor
         and not exists (select 1 from public.t2_tomon_taqdim q join public.t2_chizma_revizya e on e.id = q.manba_id
                          where q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.manba_jadval = 't2_chizma_revizya' and q.holat <> 'qaytarilgan'
                            and e.toplam_id = t.id and e.holat = 'ruxsat' and e.revizya >= r.revizya)
       order by r.id) y
     -- Obyekt filtri cheklovdan OLDIN: boshqa obyektdagi ko'p revizya bu obyektnikini siqib chiqarmasin.
     where p_obyekt_id is null or (y.obyekt_ochiq and y.obyekt_id = p_obyekt_id)
     order by y.marka, y.varaq, y.revizya limit 200) x;
  return jsonb_build_object('ok', true, 'kutilmoqda', v, 'jami', v_jami);
end $$;

-- Varaq belgisi matni: lib/loyiha-smeta/tahlil.ts LATIN_KIRILL + bosh harf + bo'shliqsiz. Kichik kirill harflar bazaning lokaliga bog'liq bo'lmasin.
create or replace function public._t2_chizma_belgi_norm_v1(p text) returns text
language sql immutable parallel safe set search_path = pg_catalog as $$
  select translate(upper(coalesce(p, '')), 'абвгдеёжзийклмнопрстуфхцчшщъыьэюяЁKPRAEOBCMXTHJ', 'АБВГДЕЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЕКРРАЭОВСМХТНЖ')
$$;

-- Marka + varaq -> «КЖ-12»; varaq maydonida bitta aniq raqam bo'lmasa (oraliq, ro'yxat, matn) - NULL. JS egizagi: varaqAniqBelgi.
create or replace function public._t2_chizma_varaq_belgi_v1(p_marka text, p_varaq text) returns text
language plpgsql immutable parallel safe set search_path = pg_catalog as $$
declare m text := regexp_replace(public._t2_chizma_belgi_norm_v1(p_marka), '[\s.]+', '', 'g'); v text := regexp_replace(public._t2_chizma_belgi_norm_v1(p_varaq), '\s+', '', 'g'); b text;
begin
  if m !~ '^[А-Я]{1,6}[0-9]{0,3}$' then return null; end if;
  b := substring(v from '^([А-Я]{1,6}[0-9]{0,3})[-–_][0-9]');
  if b is not null then
    if b <> m then return null; end if;
    v := substr(v, length(b) + 2);
  end if;
  return case when v ~ '^[0-9]+(\.[0-9]+)*[А-Я]?$' then m || '-' || v end;
end $$;

-- Bo'lim nomida aynan shu belgi bormi. JS egizagi: nomdaBelgiBormi (bir harfli marka nomdan izlanmaydi: «бетон В 25»).
create or replace function public._t2_chizma_nomda_belgi_v1(p_nom text, p_belgi text) returns boolean
language plpgsql immutable parallel safe set search_path = pg_catalog as $$
declare m text := split_part(p_belgi, '-', 1); v text := substr(p_belgi, length(split_part(p_belgi, '-', 1)) + 2);
  c_raqam constant text := '[0-9]+(?:\.[0-9]+)*[А-Я]?';
begin
  if p_belgi is null or m !~ '^[А-Я]{2,6}[0-9]{0,3}$' or v = '' then return false; end if;
  return exists (
    select 1 from regexp_matches(public._t2_chizma_belgi_norm_v1(p_nom),
      '(?:^|[^А-ЯA-Z0-9])' || m || '(?:[\s–_-]{0,3}|[\s,]{0,2}Л(?:ИСТ)?\.?\s*)(' || c_raqam || '(?:\s*,\s*' || c_raqam || ')*)'
      || '(?![А-ЯA-Z0-9])(?!\s*[–—/…-]\s*[0-9])(?!\s*\.{1,3}\s*[0-9])(?!\s*,\s*[0-9])', 'g') x,
      unnest(string_to_array(x[1], ',')) as d(raqam)
     where btrim(d.raqam) = v);
end $$;

create or replace function public.t2_chizma_tasir_belgi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; t public.t2_chizma_toplam; v_egasi bigint; v_oz boolean; v_fakt boolean; v_belgi text; v_jami integer; v_qator jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into r from public.t2_chizma_revizya where id = p_revizya_id;
  select * into t from public.t2_chizma_toplam where id = r.toplam_id;
  if t.id is null or not public._t2_chizma_revizya_kor(p_kompaniya_id, p_revizya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi');
  end if;
  v_belgi := public._t2_chizma_varaq_belgi_v1(t.marka, t.varaq);
  if v_belgi is null then return jsonb_build_object('ok', false, 'code', 'BELGI', 'error', 'Varaq raqami bitta aniq belgi emas'); end if;
  select o.kompaniya_id into v_egasi from public.t2_obyekt o where o.id = t.obyekt_id;
  if v_egasi is null or not (v_egasi = p_kompaniya_id
       or (public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'obyekt_holat', 'korish', t.obyekt_id) and public._t2_chizma_oluvchi(v_egasi, t.id))) then
    return jsonb_build_object('ok', true, 'yopiq', true, 'oz_obyekt', false, 'fakt_ochiq', false, 'jami', null, 'bolimlar', '[]'::jsonb, 'qatorlar', '[]'::jsonb);
  end if;
  v_oz := v_egasi = p_kompaniya_id;
  v_fakt := v_oz or public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'fakt', 'korish', t.obyekt_id);
  with recursive q as materialized (
    select q1.id, q1.ota_id, q1.tur, q1.kod, q1.nom, q1.birlik, q1.tartib from public.t2_qator q1
     where q1.obyekt_id = t.obyekt_id and q1.versiya_holat = 'faol' and q1.tur in ('rz', 'bl')
  ), ildiz as (
    select q.id, 'belgi'::text as manba, 1 as ustun from q where q.tur = 'rz' and public._t2_chizma_nomda_belgi_v1(q.nom, v_belgi)
    union all
    select q.id, 'xarita', 2 from q join public.t2_loyiha_varaq_xarita x on x.bolim_qator_id = q.id
     where x.kompaniya_id = v_egasi and x.obyekt_id = t.obyekt_id and regexp_replace(public._t2_chizma_belgi_norm_v1(x.varaq), '\s+', '', 'g') = v_belgi
    union all
    select q.id, 'miqdor', 3 from q join public.t2_loyiha_moslik s on s.qator_id = q.id and s.kompaniya_id = v_egasi
      join public.t2_loyiha_miqdor m on m.id = s.miqdor_id and m.kompaniya_id = v_egasi and m.obyekt_id = t.obyekt_id
     where q.tur = 'bl' and regexp_replace(public._t2_chizma_belgi_norm_v1(m.varaq), '\s+', '', 'g') = v_belgi and m.holat = 'tasdiqlangan' and not m.eskirgan
  ), daraxt as (
    select i.id, i.manba, i.ustun, 0 as d from ildiz i
    union all
    select c.id, e.manba, e.ustun, e.d + 1 from daraxt e join q c on c.ota_id = e.id where e.d < 12 and e.manba <> 'miqdor'
  ), ish as (
    select distinct on (q.id) q.id, q.ota_id, q.kod, q.nom, q.birlik, q.tartib, e.manba from daraxt e join q on q.id = e.id and q.tur = 'bl' order by q.id, e.ustun
  ), bir as (select * from ish order by tartib, id limit 300)
  select (select count(*) from ish), coalesce(jsonb_agg(jsonb_build_object('qator_id', b.id, 'kod', b.kod, 'nom', b.nom, 'birlik', b.birlik, 'manba', b.manba,
           'bolim', (with recursive ota as (
                       select q2.id, q2.ota_id, q2.tur, q2.nom, 0 as d from q q2 where q2.id = b.ota_id
                       union all select p.id, p.ota_id, p.tur, p.nom, o.d + 1 from q p join ota o on p.id = o.ota_id where o.d < 12)
                     select o.nom from ota o where o.tur = 'rz' order by o.d limit 1),
           'fakt_hajm', case when v_fakt then (select h.fakt_hajm from public.t2_qator_holat h where h.qator_id = b.id limit 1) end) order by b.tartib, b.id), '[]'::jsonb)
    into v_jami, v_qator from bir b;
  return jsonb_build_object('ok', true, 'yopiq', false, 'oz_obyekt', v_oz, 'fakt_ochiq', v_fakt, 'jami', v_jami, 'qatorlar', v_qator,
    -- Hech narsa topilmasa obyekt egasi varaqni bo'limga o'zi bog'laydi: ro'yxat FAQAT unga.
    'bolimlar', case when v_oz and v_jami = 0 then coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'nom', q.nom) order by q.tartib, q.id)
        from (select q1.id, q1.nom, q1.tartib from public.t2_qator q1
               where q1.obyekt_id = t.obyekt_id and q1.tur = 'rz' and q1.versiya_holat = 'faol' and length(btrim(coalesce(q1.nom, ''))) > 0
               order by q1.tartib, q1.id limit 1000) q), '[]'::jsonb) else '[]'::jsonb end);
end $$;

comment on function public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint) is 'versiya: texnik - t2_qator o''qilmaydi. Buyurtmachi tasdig''ini kutayotgan revizya: faqat varaq nomi, raqami, sanasi (faylsiz).';
comment on function public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint) is 'versiya: versiya - faqat versiya_holat = faol qatorlar (kod, nom, birlik) va fakt hajmi; narx/summa o''qilmaydi.';

revoke all on function public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint), public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint), public._t2_chizma_belgi_norm_v1(text),
  public._t2_chizma_varaq_belgi_v1(text,text), public._t2_chizma_nomda_belgi_v1(text,text) from public, anon, authenticated;
grant execute on function public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint), public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint) to service_role;
commit;
