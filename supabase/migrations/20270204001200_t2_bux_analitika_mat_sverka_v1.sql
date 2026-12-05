-- T2-BUXGALTERIYA-S1 - Analitika (kat, material, qator_id) + MAT sverka (egasi qarori 04.12: MAT tannarxi IKKI manbadan, farq bilan).
-- ADR: docs/architecture/ADR_BUXGALTERIYA_DAFTAR.md §2.2 (D2) va §3.2 (MAT-IKKI-OLCHOV). Yo'l xaritasi: BUXGALTERIYA_YOL_XARITASI.md, bo'lak S1.
-- DUBLIKAT YASALMAYDI: mavjud t2_bux_provodka ga 3 ta NULL ruxsat ustun + 1 qisman indeks; yangi jadval YO'Q; trigger YO'Q.
-- Pul: numeric(18,2) so'm; NULL = noma'lum (hech qachon 0 emas); QQS siz; ustamasiz (to'g'ri xarajat). Eski qatorlar (NULL ustunlar) buzilmaydi.
--
-- 1) t2_bux_provodka.kat / material / qator_id (nullable), indeks (kompaniya_id, obyekt_id, kat, sana) where obyekt_id is not null.
-- 2) t2_bux_sozlama.mat_manba_a ('xarajat' | 'daftar'): A tomon manbasi (faza 1: bosh buxgalter xarajati t2_xarajat; faza 2: daftar 2010).
-- 3) _t2_bux_sync: idempotentlik kalitiga kat/material/qator_id qo'shildi (NULL bo'lsa eski xatti-harakat AYNAN bir xil: OLD-vs-NEW testi).
-- 4) _t2_bux_kerak_v3 o'rami (P4 usuli): ombor kirimi -> kat='МАТ' + material kaliti; xarajat -> kat. Boshqa manbalar o'zgarmaydi.
-- 5) _t2_bux_mat_kalit(nomi): qidiruvKaliti (frontend/src/i18n/lotin-kirill.ts) bilan bir xil normallashtirish (t2_sklad_harakat da material id yo'q).
-- 6) t2_bux_mat_sverka_v1 (o'qish): obyektlar -> materiallar -> hujjatlar; A, B, farq = A - B (faqat ikkala tomon ma'lum bo'lsa), sabablar.
-- 7) t2_bux_mat_manba_v1 (yozish): A manbasini almashtirish (accounting.approve).
-- Qolda provodkaga kat/material parametri QO'SHILMADI (ixtiyoriy, imzo o'zgarmasin); M-29 sarfi (2010, qator_id) - S2 bo'lagi.
-- Eslatma: migratsiyalar prodga qo'llanmagan (ADR §1) - eski provodkalar yo'q; qo'llangan bazada eski NULL-kat qatorlar birinchi sinxronda
-- storno+qayta yoziladi (sof summa o'zgarmaydi), yopiq oyda esa «otkazildi» deb sanaladi (yopiq davr bloki).
begin;

-- 1. Analitika ustunlari (NULL ruxsat)
alter table public.t2_bux_provodka add column if not exists kat text;
alter table public.t2_bux_provodka add column if not exists material text;
alter table public.t2_bux_provodka add column if not exists qator_id bigint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_bux_provodka_kat_chk') then
    alter table public.t2_bux_provodka add constraint t2_bux_provodka_kat_chk
      check (kat is null or kat in ('ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'SUB', 'OTK', 'NAK'));
  end if;
end $$;
comment on column public.t2_bux_provodka.kat is 'Xarajat elementi (ЧЕЛ/МАШ/МАТ/ОБ/SUB/OTK; NAK - ustama, S3). NULL = noma''lum/ko''rsatilmagan.';
comment on column public.t2_bux_provodka.material is 'Normallashgan material kaliti (_t2_bux_mat_kalit(nomi)). NULL = materialsiz.';
comment on column public.t2_bux_provodka.qator_id is 'Smeta qatori (faqat F-2/M-29 manbasidan, S2/S4). NULL = bog''lanmagan.';
create index if not exists t2_bux_provodka_obyekt_kat_idx on public.t2_bux_provodka (kompaniya_id, obyekt_id, kat, sana) where obyekt_id is not null;

-- 2. Sozlama: MAT A tomon manbasi
alter table public.t2_bux_sozlama add column if not exists mat_manba_a text not null default 'xarajat';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_bux_sozlama_mat_manba_a_chk') then
    alter table public.t2_bux_sozlama add constraint t2_bux_sozlama_mat_manba_a_chk check (mat_manba_a in ('xarajat', 'daftar'));
  end if;
end $$;
comment on column public.t2_bux_sozlama.mat_manba_a is 'MAT sverka A tomoni: xarajat = t2_xarajat (kat=МАТ, faza 1: 1C hali daftar) | daftar = daftar 2010 (kat=МАТ, faza 2).';

-- 3. Material kaliti: qidiruvKaliti(nomi) ning SQL ko'zgusi (kirill -> lotin, registr, apostrof, bo'shliq). Parite testi: pglite.
-- Markaziy pul yaxlitlash: ombor harakati summasi = round(hajm * narx, 2). BITTA joyda (HISOB_YADRO_SQL da ro'yxatga olingan);
-- boshqa funksiyalar round/cast yozmaydi, shu funksiyani chaqiradi. NULL narx yoki hajm -> NULL (noma'lum, 0 emas). QQS siz.
create or replace function public._t2_sklad_summa_v1(p_obyomi numeric, p_narx numeric) returns numeric
language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when p_obyomi is null or p_narx is null then null else round(p_obyomi * p_narx, 2) end
$$;
revoke all on function public._t2_sklad_summa_v1(numeric, numeric) from public, anon, authenticated;

create or replace function public._t2_bux_mat_kalit(p_nomi text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(btrim(regexp_replace(
    translate(
      replace(replace(replace(replace(replace(replace(replace(
        replace(
          regexp_replace(
            regexp_replace(
              translate(lower(coalesce(p_nomi, '')), 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЎҚҒҲ', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюяўқғҳ'),
              '[ʻʼ‘’''`´]', '', 'g'),
            '(?<=[бвгджзйклмнпрстфхцчшщқғҳ])е', 'e', 'g'),
          'е', 'ye'),
        'ё', 'yo'), 'ц', 'ts'), 'ч', 'ch'), 'ш', 'sh'), 'щ', 'sh'), 'ю', 'yu'), 'я', 'ya'),
      'абвгджзийклмнопрстуфхыэўқғҳъь', 'abvgdjziyklmnoprstufxieoqgh'),
    '\s+', ' ', 'g')), '')
$$;

-- 4. Sinxron: kalitga kat/material/qator_id (yadro_v2 versiyasi + 3 analitika; NULL = 0/'' sifatida solishtiriladi => eski kalit bilan bir xil)
create or replace function public._t2_bux_sync(p_kompaniya_id bigint, p_actor_id bigint, p_turlar text[], p_kerak jsonb, p_dry boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_yangi integer; v_storno integer; v_yopiq integer; v_otk integer; v_oylar text[]; v_blok boolean;
begin
  v_blok := coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true);
  with d0 as (
    select * from jsonb_to_recordset(coalesce(p_kerak, '[]'::jsonb))
      as x(manba_tur text, manba_id bigint, qism text, sana date, dt_kod text, kt_kod text, summa numeric, kontragent_id bigint, shartnoma_id bigint, obyekt_id bigint,
           kat text, material text, qator_id bigint)
  ), d as (
    select manba_tur, manba_id, qism, sana, dt_kod, kt_kod, coalesce(kontragent_id, 0) as k0, coalesce(shartnoma_id, 0) as s0, coalesce(obyekt_id, 0) as o0,
           coalesce(kat, '') as kt0, coalesce(material, '') as m0, coalesce(qator_id, 0) as q0, sum(summa) as summa
      from d0 group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
  ), c as (
    select manba_tur, manba_id, qism, sana, dt_kod, kt_kod, coalesce(kontragent_id, 0) as k0, coalesce(shartnoma_id, 0) as s0, coalesce(obyekt_id, 0) as o0,
           coalesce(kat, '') as kt0, coalesce(material, '') as m0, coalesce(qator_id, 0) as q0, sum(summa) as summa
      from public.t2_bux_provodka where kompaniya_id = p_kompaniya_id and manba_tur = any (p_turlar) group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
  ), delta0 as (
    select coalesce(d.manba_tur, c.manba_tur) as manba_tur, coalesce(d.manba_id, c.manba_id) as manba_id, coalesce(d.qism, c.qism) as qism,
           coalesce(d.sana, c.sana) as sana, coalesce(d.dt_kod, c.dt_kod) as dt_kod, coalesce(d.kt_kod, c.kt_kod) as kt_kod,
           nullif(coalesce(d.k0, c.k0), 0) as kontragent_id, nullif(coalesce(d.s0, c.s0), 0) as shartnoma_id, nullif(coalesce(d.o0, c.o0), 0) as obyekt_id,
           nullif(coalesce(d.kt0, c.kt0), '') as kat, nullif(coalesce(d.m0, c.m0), '') as material, nullif(coalesce(d.q0, c.q0), 0) as qator_id,
           coalesce(d.summa, 0) - coalesce(c.summa, 0) as farq
      from d full join c on d.manba_tur = c.manba_tur and d.manba_id = c.manba_id and d.qism = c.qism and d.sana = c.sana
                        and d.dt_kod = c.dt_kod and d.kt_kod = c.kt_kod and d.k0 = c.k0 and d.s0 = c.s0 and d.o0 = c.o0
                        and d.kt0 = c.kt0 and d.m0 = c.m0 and d.q0 = c.q0
     where coalesce(d.summa, 0) <> coalesce(c.summa, 0)
  ), delta as (
    select x.*, exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', x.sana)::date) as yopiq
      from delta0 x
  ), ins as (
    insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, aktor_id, kat, material, qator_id)
    select p_kompaniya_id, sana, dt_kod, kt_kod, farq, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, 'avto', p_actor_id, kat, material, qator_id
      from delta where not p_dry and not (v_blok and yopiq)
    returning 1
  )
  select count(*) filter (where farq > 0 and not (v_blok and yopiq)), count(*) filter (where farq < 0 and not (v_blok and yopiq)),
         count(*) filter (where yopiq and not v_blok), count(*) filter (where yopiq and v_blok),
         coalesce(array_agg(distinct to_char(date_trunc('month', delta.sana), 'YYYY-MM')), array[]::text[])
    into v_yangi, v_storno, v_yopiq, v_otk, v_oylar
    from delta;
  return jsonb_build_object('yangi', v_yangi, 'storno', v_storno, 'yopiq_davr_ogohlantirish', v_yopiq, 'yopiq_davr_otkazildi', v_otk, 'oylar', to_jsonb(v_oylar));
end $$;

-- 5. «Bo'lishi kerak» to'plami (v3 o'rami): ombor kirimi -> kat='МАТ' + material kaliti; xarajat -> o'z kat i. Eski v3 -> _s1asos (P4 usuli; takror qo'llashda xavfsiz).
do $$ begin
  if to_regprocedure('public._t2_bux_kerak_v3_s1asos(bigint)') is null then
    alter function public._t2_bux_kerak_v3(bigint) rename to _t2_bux_kerak_v3_s1asos;
  end if;
end $$;
create or replace function public._t2_bux_kerak_v3(p_kompaniya_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(
           case
             when e.v ->> 'manba_tur' = 'ombor_kirim' and h.id is not null
               then e.v || jsonb_build_object('kat', 'МАТ', 'material', public._t2_bux_mat_kalit(h.nomi))
             when e.v ->> 'manba_tur' = 'xarajat' and x.kat is not null
               then e.v || jsonb_build_object('kat', x.kat)
             else e.v
           end order by e.n), '[]'::jsonb)
    from jsonb_array_elements(public._t2_bux_kerak_v3_s1asos(p_kompaniya_id)) with ordinality as e(v, n)
    left join public.t2_qarz_asos a on e.v ->> 'manba_tur' = 'ombor_kirim' and a.id = (e.v ->> 'manba_id')::bigint and a.kompaniya_id = p_kompaniya_id
    left join public.t2_sklad_harakat h on h.id = a.sklad_harakat_id and h.kompaniya_id = p_kompaniya_id
    left join public.t2_xarajat x on e.v ->> 'manba_tur' = 'xarajat' and x.id = (e.v ->> 'manba_id')::bigint and x.kompaniya_id = p_kompaniya_id
$$;

-- 6. Farq qoidasi (bitta joyda): farq = A - B FAQAT ikkala tomon ma'lum va B to'liq (narxsiz yo'q) bo'lsa; aks holda NULL + sabablar. Hech qachon 0 emas.
create or replace function public._t2_bux_mat_farq(p_a numeric, p_b numeric, p_narxsiz integer, p_a_kesim_yoq boolean default false) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare v_s text[] := array[]::text[]; v_farq numeric; v_holat text;
begin
  if p_a_kesim_yoq then v_s := array_append(v_s, 'A_material_yoq'::text); elsif p_a is null then v_s := array_append(v_s, 'A_yoq'::text); end if;
  if p_b is null and coalesce(p_narxsiz, 0) = 0 then v_s := array_append(v_s, 'B_yoq'::text); end if;
  if coalesce(p_narxsiz, 0) > 0 then v_s := array_append(v_s, 'narxsiz'::text); end if;
  if cardinality(v_s) = 0 then
    v_farq := p_a - p_b;
    v_holat := case when v_farq = 0 then 'mos' when v_farq > 0 then 'a_kop' else 'b_kop' end;
  else
    v_farq := null;
    -- narxsiz birinchi (B to'liq emas - eng amaliy signal); keyin: bitta tomon yo'q; ikkalasi yo'q
    v_holat := case when coalesce(p_narxsiz, 0) > 0 then 'narxsiz'
                    when (p_a_kesim_yoq or p_a is null) <> (p_b is null) then 'bir_tomon_yoq'
                    else 'malumot_yoq' end;
  end if;
  return jsonb_build_object('farq', v_farq, 'holat', v_holat, 'sabablar', to_jsonb(v_s));
end $$;

-- 7. MAT sverka (O'QISH). Rejim: obyekt yo'q -> obyektlar; obyekt bor -> materiallar; obyekt + material -> hujjatlar (material '' = materialsiz chelak).
-- A: faza 1 (mat_manba_a='xarajat') t2_xarajat kat=МАТ faol (material kesimi YO'Q: «materialsiz» chelak); faza 2 ('daftar') daftar 2010 kat=МАТ sof (Dt - Kt).
-- B: t2_sklad_harakat prixod, narx NOT NULL, summa = round(obyomi * narx, 2), QQS siz; narxsiz qatorlar summaga QO'SHILMAYDI, soni alohida.
create or replace function public.t2_bux_mat_sverka_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null,
  p_dan date default null, p_gacha date default null, p_material text default null, p_limit integer default 500)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 500), 1), 2000); v_manba text; v_mat text; v_res jsonb; v_jami integer;
  v_a numeric; v_a_soni integer; v_b numeric; v_b_soni integer; v_narxsiz integer; v_obyektsiz integer; v_nom text; v_f jsonb; v_q jsonb; v_ms jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_dan is not null and p_gacha is not null and p_dan > p_gacha then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if p_material is not null and p_obyekt_id is null then return jsonb_build_object('ok', false, 'code', 'MATERIAL_OBYEKT_KERAK'); end if;
  if p_obyekt_id is not null then
    select o.nom into v_nom from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  end if;
  v_manba := coalesce((select s.mat_manba_a from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), 'xarajat');
  v_mat := case when p_material is null then null else coalesce(public._t2_bux_mat_kalit(p_material), '') end;

  -- ===== 1. OBYEKTLAR =====
  if p_obyekt_id is null then
    with a as (
      select coalesce(x.obyekt_id, 0) as obyekt_id, sum(x.summa) as summa, count(*)::integer as soni
        from public.t2_xarajat x
       where v_manba = 'xarajat' and x.kompaniya_id = p_kompaniya_id and x.kat = 'МАТ' and x.holat = 'faol'
         and (p_dan is null or x.sana >= p_dan) and (p_gacha is null or x.sana <= p_gacha)
       group by coalesce(x.obyekt_id, 0)
      union all
      select coalesce(p.obyekt_id, 0), sum(case when p.dt_kod = '2010' then p.summa else -p.summa end), count(*)::integer
        from public.t2_bux_provodka p
       where v_manba = 'daftar' and p.kompaniya_id = p_kompaniya_id and p.kat = 'МАТ' and (p.dt_kod = '2010' or p.kt_kod = '2010')
         and (p_dan is null or p.sana >= p_dan) and (p_gacha is null or p.sana <= p_gacha)
       group by coalesce(p.obyekt_id, 0)
    ), b as (
      select h.obyekt_id, sum(public._t2_sklad_summa_v1(h.obyomi, h.narx)) as summa, count(*) filter (where h.narx is not null)::integer as soni, count(*) filter (where h.narx is null)::integer as narxsiz
        from public.t2_sklad_harakat h
       where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyekt_id is not null
         and (p_dan is null or h.sana >= p_dan) and (p_gacha is null or h.sana <= p_gacha)
       group by h.obyekt_id
    ), j as (
      select coalesce(a.obyekt_id, b.obyekt_id) as obyekt_id, a.summa as a_summa, a.soni as a_soni, b.summa as b_summa, coalesce(b.soni, 0) as b_soni, coalesce(b.narxsiz, 0) as narxsiz
        from a full join b on b.obyekt_id = a.obyekt_id
    ), z as (
      select j.*, o.nom, public._t2_bux_mat_farq(j.a_summa, j.b_summa, j.narxsiz) as f from j left join public.t2_obyekt o on o.id = nullif(j.obyekt_id, 0) and o.kompaniya_id = p_kompaniya_id
    )
    select count(*)::integer, coalesce(jsonb_agg(jsonb_build_object('obyekt_id', nullif(z.obyekt_id, 0), 'nom', z.nom, 'a_summa', z.a_summa, 'a_soni', coalesce(z.a_soni, 0),
             'b_summa', z.b_summa, 'b_soni', z.b_soni, 'narxsiz_qator', z.narxsiz, 'farq', z.f -> 'farq', 'holat', z.f ->> 'holat', 'sabablar', z.f -> 'sabablar')
             order by z.nom nulls last, z.obyekt_id nulls last) filter (where z.rn <= v_lim), '[]'::jsonb)
      into v_jami, v_q
      from (select z0.*, row_number() over (order by z0.nom nulls last, z0.obyekt_id nulls last) as rn from z z0) z;
    select count(*)::integer into v_obyektsiz from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyekt_id is null
       and (p_dan is null or h.sana >= p_dan) and (p_gacha is null or h.sana <= p_gacha);
    return jsonb_build_object('ok', true, 'rejim', 'obyektlar', 'a_manba', v_manba, 'dan', p_dan, 'gacha', p_gacha, 'jami', v_jami, 'limit', v_lim,
      'qatorlar', v_q, 'obyektsiz_prixod_soni', v_obyektsiz);
  end if;

  -- ===== 2. MATERIALLAR (obyekt ichida) =====
  if v_mat is null then
    with a as (
      select ''::text as mkey, sum(x.summa) as summa, count(*)::integer as soni
        from public.t2_xarajat x
       where v_manba = 'xarajat' and x.kompaniya_id = p_kompaniya_id and x.kat = 'МАТ' and x.holat = 'faol' and x.obyekt_id = p_obyekt_id
         and (p_dan is null or x.sana >= p_dan) and (p_gacha is null or x.sana <= p_gacha)
      having count(*) > 0
      union all
      select coalesce(p.material, ''), sum(case when p.dt_kod = '2010' then p.summa else -p.summa end), count(*)::integer
        from public.t2_bux_provodka p
       where v_manba = 'daftar' and p.kompaniya_id = p_kompaniya_id and p.obyekt_id = p_obyekt_id and p.kat = 'МАТ' and (p.dt_kod = '2010' or p.kt_kod = '2010')
         and (p_dan is null or p.sana >= p_dan) and (p_gacha is null or p.sana <= p_gacha)
       group by coalesce(p.material, '')
    ), b0 as (
      select coalesce(public._t2_bux_mat_kalit(h.nomi), '(nomsiz)') as mkey, h.nomi, h.narx, public._t2_sklad_summa_v1(h.obyomi, h.narx) as summa
        from public.t2_sklad_harakat h
       where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
         and (p_dan is null or h.sana >= p_dan) and (p_gacha is null or h.sana <= p_gacha)
    ), b as (
      select mkey, sum(summa) as summa, count(*) filter (where narx is not null)::integer as soni, count(*) filter (where narx is null)::integer as narxsiz,
             min(nomi) as nom, (array_agg(distinct nomi))[1:5] as nomlar
        from b0 group by mkey
    ), j as (
      select coalesce(b.mkey, a.mkey) as mkey, b.nom, b.nomlar, a.summa as a_summa, a.soni as a_soni, b.summa as b_summa, coalesce(b.soni, 0) as b_soni, coalesce(b.narxsiz, 0) as narxsiz
        from b full join a on a.mkey = b.mkey
    )
    select coalesce(jsonb_agg(jsonb_build_object('material', nullif(y.mkey, ''), 'nom', y.nom, 'nomlar', to_jsonb(y.nomlar), 'a_summa', y.a_summa, 'a_soni', y.a_soni,
             'b_summa', y.b_summa, 'b_soni', y.b_soni, 'narxsiz_qator', y.narxsiz, 'materialsiz', y.mkey = '',
             'farq', y.f -> 'farq', 'holat', y.f ->> 'holat', 'sabablar', y.f -> 'sabablar') order by y.mkey), '[]'::jsonb), count(*)::integer
      into v_q, v_jami
      from (select j.*, case when j.mkey = '' then jsonb_build_object('farq', null, 'holat', 'materialsiz', 'sabablar', jsonb_build_array('materialsiz_chelak'))
                             else public._t2_bux_mat_farq(case when v_manba = 'xarajat' then null else j.a_summa end, j.b_summa, j.narxsiz, v_manba = 'xarajat') end as f
              from j order by j.mkey limit v_lim) y;
    -- obyekt jami (A: butun obyekt; B: narxli prixodlar; farq faqat ikkala tomon ma'lum bo'lsa)
    select (select sum(summa) from (select x.summa from public.t2_xarajat x where v_manba = 'xarajat' and x.kompaniya_id = p_kompaniya_id and x.kat = 'МАТ' and x.holat = 'faol'
              and x.obyekt_id = p_obyekt_id and (p_dan is null or x.sana >= p_dan) and (p_gacha is null or x.sana <= p_gacha)
            union all select case when p.dt_kod = '2010' then p.summa else -p.summa end from public.t2_bux_provodka p where v_manba = 'daftar' and p.kompaniya_id = p_kompaniya_id
              and p.obyekt_id = p_obyekt_id and p.kat = 'МАТ' and (p.dt_kod = '2010' or p.kt_kod = '2010') and (p_dan is null or p.sana >= p_dan) and (p_gacha is null or p.sana <= p_gacha)) t),
           (select count(*)::integer from (select 1 from public.t2_xarajat x where v_manba = 'xarajat' and x.kompaniya_id = p_kompaniya_id and x.kat = 'МАТ' and x.holat = 'faol'
              and x.obyekt_id = p_obyekt_id and (p_dan is null or x.sana >= p_dan) and (p_gacha is null or x.sana <= p_gacha)
            union all select 1 from public.t2_bux_provodka p where v_manba = 'daftar' and p.kompaniya_id = p_kompaniya_id
              and p.obyekt_id = p_obyekt_id and p.kat = 'МАТ' and (p.dt_kod = '2010' or p.kt_kod = '2010') and (p_dan is null or p.sana >= p_dan) and (p_gacha is null or p.sana <= p_gacha)) t2),
           sum(public._t2_sklad_summa_v1(h.obyomi, h.narx)), (count(*) filter (where h.narx is not null))::integer, (count(*) filter (where h.narx is null))::integer
      into v_a, v_a_soni, v_b, v_b_soni, v_narxsiz
      from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
       and (p_dan is null or h.sana >= p_dan) and (p_gacha is null or h.sana <= p_gacha);
    v_a := case when v_a_soni = 0 then null else v_a end;
    v_f := public._t2_bux_mat_farq(v_a, v_b, v_narxsiz);
    return jsonb_build_object('ok', true, 'rejim', 'materiallar', 'obyekt_id', p_obyekt_id, 'obyekt_nom', v_nom, 'a_manba', v_manba, 'dan', p_dan, 'gacha', p_gacha,
      'jami', v_jami, 'limit', v_lim, 'qatorlar', v_q,
      'obyekt_jami', jsonb_build_object('a_summa', v_a, 'a_soni', v_a_soni, 'b_summa', v_b, 'b_soni', v_b_soni, 'narxsiz_qator', v_narxsiz,
                                        'farq', v_f -> 'farq', 'holat', v_f ->> 'holat', 'sabablar', v_f -> 'sabablar'));
  end if;

  -- ===== 3. HUJJATLAR (obyekt + material) =====
  select coalesce(jsonb_agg(d.j order by d.sana, d.tomon, d.id), '[]'::jsonb), count(*)::integer into v_q, v_jami from (
    select 'B'::text as tomon, h.id, h.sana, jsonb_build_object('tomon', 'B', 'id', h.id, 'sana', h.sana, 'nomi', h.nomi, 'birligi', h.birligi, 'obyomi', h.obyomi, 'narx', h.narx,
             'summa', case when h.narx is null then null else public._t2_sklad_summa_v1(h.obyomi, h.narx) end, 'narxsiz', h.narx is null, 'postavshik', h.postavshik, 'turi', h.turi, 'manba', h.manba,
             'hujjat', (select coalesce(nullif(btrim(coalesce(a.hujjat_raqam, '')), ''), nullif(btrim(coalesce(a.nomi, '')), '')) from public.t2_qarz_asos a
                         where a.sklad_harakat_id = h.id and a.kompaniya_id = p_kompaniya_id order by a.id limit 1)) as j
      from public.t2_sklad_harakat h
     where v_mat <> '' and h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
       and public._t2_bux_mat_kalit(h.nomi) = v_mat and (p_dan is null or h.sana >= p_dan) and (p_gacha is null or h.sana <= p_gacha)
    union all
    select 'A', x.id, x.sana, jsonb_build_object('tomon', 'A', 'manba', 'xarajat', 'id', x.id, 'sana', x.sana, 'summa', x.summa, 'hujjat', x.hujjat_ref, 'izoh', x.izoh)
      from public.t2_xarajat x
     where v_manba = 'xarajat' and v_mat = '' and x.kompaniya_id = p_kompaniya_id and x.kat = 'МАТ' and x.holat = 'faol' and x.obyekt_id = p_obyekt_id
       and (p_dan is null or x.sana >= p_dan) and (p_gacha is null or x.sana <= p_gacha)
    union all
    select 'A', p.id, p.sana, jsonb_build_object('tomon', 'A', 'manba', 'daftar', 'id', p.id, 'sana', p.sana, 'dt', p.dt_kod, 'kt', p.kt_kod,
             'summa', case when p.dt_kod = '2010' then p.summa else -p.summa end, 'manba_tur', p.manba_tur, 'manba_id', p.manba_id, 'tur', p.tur,
             'hujjat', public._t2_bux_hujjat_nomi(p_kompaniya_id, p.manba_tur, p.manba_id))
      from public.t2_bux_provodka p
     where v_manba = 'daftar' and p.kompaniya_id = p_kompaniya_id and p.obyekt_id = p_obyekt_id and p.kat = 'МАТ' and (p.dt_kod = '2010' or p.kt_kod = '2010')
       and coalesce(p.material, '') = v_mat and (p_dan is null or p.sana >= p_dan) and (p_gacha is null or p.sana <= p_gacha)
     order by 3, 1, 2 limit v_lim) d;
  return jsonb_build_object('ok', true, 'rejim', 'hujjatlar', 'obyekt_id', p_obyekt_id, 'obyekt_nom', v_nom, 'material', v_mat, 'a_manba', v_manba, 'dan', p_dan, 'gacha', p_gacha,
    'jami', v_jami, 'limit', v_lim, 'qatorlar', v_q,
    'izoh', case when v_manba = 'xarajat' and v_mat <> '' then 'A (xarajat) material kesimiga ega emas: u «materialsiz» chelakda (material = bo''sh) ko''rinadi.' else null end);
end $$;

-- 8. A manbasini almashtirish (YOZISH, idempotent, audit)
create or replace function public.t2_bux_mat_manba_v1(p_actor_id bigint, p_kompaniya_id bigint, p_manba text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.approve');
  if p_manba is null or p_manba not in ('xarajat', 'daftar') then return jsonb_build_object('ok', false, 'code', 'MANBA_NOTOGRI'); end if;
  insert into public.t2_bux_sozlama(kompaniya_id, mat_manba_a) values (p_kompaniya_id, p_manba)
  on conflict (kompaniya_id) do update set mat_manba_a = excluded.mat_manba_a, yangilandi = now();
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_mat_manba', 'buxgalteriya', null, format('manba=%s', p_manba), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'mat_manba_a', p_manba);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_mat_manba_v1', v_res);
  return v_res;
end $$;

-- Grantlar (V1 dagidek: faqat service_role)
revoke all on function public._t2_bux_mat_kalit(text) from public, anon, authenticated;
revoke all on function public._t2_bux_mat_farq(numeric, numeric, integer, boolean) from public, anon, authenticated;
revoke all on function public._t2_bux_kerak_v3(bigint) from public, anon, authenticated;
revoke all on function public._t2_bux_kerak_v3_s1asos(bigint) from public, anon, authenticated;
revoke all on function public._t2_bux_sync(bigint, bigint, text[], jsonb, boolean) from public, anon, authenticated;
revoke all on function public.t2_bux_mat_sverka_v1(bigint, bigint, bigint, date, date, text, integer) from public, anon, authenticated;
revoke all on function public.t2_bux_mat_manba_v1(bigint, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_bux_mat_sverka_v1(bigint, bigint, bigint, date, date, text, integer) to service_role;
grant execute on function public.t2_bux_mat_manba_v1(bigint, bigint, text, uuid) to service_role;

commit;
