-- 20270223120000 — PROVODKA QOIDALARI (egasi tasdig'i 2026-12-25). Hujjat: docs/buxgalteriya/PROVODKA_QOIDALARI_2026_12.md.
-- 1) avans alohida hisobda (6310 / 4310) va Forma-3 / kirim bo'lganda zachet; 2) qo'lda yozuvda dalil va dublikat ogohlantirishi;
-- 3) avto provodkada kontragent/obyekt; 4) fakturalanmagan ishlar (o'qish); 5) soxta «yashil» holatlar va o'z daftar akt sverkasi; 6) ish haqi ogohlantirishi.
-- OLDIN YOZILGAN PROVODKALAR O'ZGARMAYDI: ular t2_bux_eski_qoida ro'yxatiga olinadi va eski qoida bilan hisoblanaveradi.
-- Yangi qoidaga o'tkazish - faqat t2_bux_qayta_otkazish_v1 (alohida buyruq). Bu migratsiya jurnalga HECH NARSA yozmaydi.
begin;

-- ---------- 0. Eski qoida bilan yozilgan hujjatlar (faqat birinchi qo'llashda to'ldiriladi: takror qo'llash yangi hujjatni «eski» qilib qo'ymaydi)
do $$ begin
  if to_regclass('public.t2_bux_eski_qoida') is null then
    create table public.t2_bux_eski_qoida (
      kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
      manba_tur text not null,
      manba_id bigint not null,
      qayta_vaqt timestamptz,
      qayta_actor bigint,
      primary key (kompaniya_id, manba_tur, manba_id)
    );
    insert into public.t2_bux_eski_qoida(kompaniya_id, manba_tur, manba_id)
    select distinct x.kompaniya_id, x.manba_tur, x.manba_id from (
      select p.kompaniya_id, p.manba_tur, p.manba_id from public.t2_bux_provodka p
       where p.manba_tur in ('forma3', 'tolov', 'ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich') and p.manba_id is not null
       group by p.kompaniya_id, p.manba_tur, p.manba_id, p.qism, p.dt_kod, p.kt_kod, p.kontragent_id, p.shartnoma_id, p.obyekt_id
      having sum(p.summa) <> 0) x;
  end if;
end $$;
alter table public.t2_bux_eski_qoida enable row level security;
revoke all on public.t2_bux_eski_qoida from public, anon, authenticated;
comment on table public.t2_bux_eski_qoida is 'Provodka qoidalari o''zgarishidan OLDIN yozilgan hujjatlar. qayta_vaqt NULL = eski qoida bilan qoladi (jimgina qayta yozilmaydi).';

-- ---------- 1. Yangi qoida kalitlari: shablon + qoidasi bor kompaniyalar (mavjud qator o'zgarmaydi)
insert into public.t2_bux_shablon(shablon, kalit, dt_kod, kt_kod, qiymat, izoh) values
  ('pudratchi', 'tolov.avans_kirim', '5110', '6310', null, 'Buyurtmachidan olingan avans'),
  ('pudratchi', 'tolov.avans_chiqim', '4310', '5110', null, 'Yetkazuvchi / subpudratchiga berilgan avans'),
  ('pudratchi', 'avans.zachet_kirim', '6310', '4010', null, 'Forma-3 chiqqanda olingan avans zachyoti'),
  ('pudratchi', 'avans.zachet_chiqim', '6010', '4310', null, 'Kirim / akt yozilganda berilgan avans zachyoti'),
  ('buyurtmachi', 'tolov.avans_chiqim', '4310', '5110', null, 'Pudratchiga berilgan avans'),
  ('buyurtmachi', 'avans.zachet_chiqim', '6010', '4310', null, 'Kirim / akt yozilganda berilgan avans zachyoti')
on conflict (shablon, kalit) do nothing;

insert into public.t2_bux_moslik(kompaniya_id, kalit, dt_kod, kt_kod, qiymat, izoh)
select k.kompaniya_id, h.kalit, h.dt_kod, h.kt_kod, h.qiymat, h.izoh
  from (select distinct m.kompaniya_id from public.t2_bux_moslik m) k
  join public.t2_bux_shablon h on h.shablon = coalesce((select s.shablon from public.t2_bux_sozlama s where s.kompaniya_id = k.kompaniya_id), 'pudratchi')
 where h.kalit in ('tolov.avans_kirim', 'tolov.avans_chiqim', 'avans.zachet_kirim', 'avans.zachet_chiqim')
on conflict (kompaniya_id, kalit) do nothing;

-- ---------- 2. Manba turlari va hujjat yorlig'i
create or replace function public._t2_bux_turlar() returns text[]
language sql immutable as $$ select array['forma3', 'tolov', 'ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich', 'xarajat', 'taqdim', 'ish_haqi', 'm29', 'zachet_sotuv', 'zachet_xarid']::text[] $$;

do $$ begin
  if to_regprocedure('public._t2_bux_hujjat_nomi_s4asos(bigint,text,bigint)') is null then
    alter function public._t2_bux_hujjat_nomi(bigint, text, bigint) rename to _t2_bux_hujjat_nomi_s4asos;
  end if;
end $$;
create or replace function public._t2_bux_hujjat_nomi(p_kompaniya_id bigint, p_tur text, p_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_tur = 'zachet_sotuv' then public._t2_bux_hujjat_nomi_s4asos(p_kompaniya_id, 'forma3', p_id)
    when p_tur = 'zachet_xarid' then public._t2_bux_hujjat_nomi_s4asos(p_kompaniya_id, 'qarz_ish', p_id)
    else public._t2_bux_hujjat_nomi_s4asos(p_kompaniya_id, p_tur, p_id) end
$$;

-- ---------- 3. Analitika: manba hujjatdan yetishmayotgan kontragent / obyekt (faqat yagona javob bo'lsa; aks holda NULL = noma'lum)
create or replace function public._t2_bux_manba_analitika(p_kompaniya_id bigint, p_tur text, p_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kid bigint; v_ob bigint; v_j jsonb;
begin
  select k.id into v_kid from public.t2_shartnoma_tomon t
    join public.t2_shartnoma s on s.id = t.shartnoma_id and s.kompaniya_id = p_kompaniya_id
    join public.t2_kontragent k on k.kompaniya_id = p_kompaniya_id and k.inn is not null and k.inn = to_jsonb(t) ->> 'inn' and k.holat = 'faol'
   where t.shartnoma_id = p_shartnoma_id and (s.asosiy = false or t.rol ~* '(zakaz|buyurtma|заказ|mijoz|xaridor|покупат)')
   order by t.tartib, k.id limit 1;

  if p_tur = 'tolov' then
    select to_jsonb(t) into v_j from public.t2_tolov t where t.id = p_id and t.kompaniya_id = p_kompaniya_id;
    if v_j ->> 'akt_id' is not null then
      select a.obyekt_id into v_ob from public.t2_akt a where a.id = (v_j ->> 'akt_id')::bigint and a.kompaniya_id = p_kompaniya_id;
    elsif v_j ->> 'sub_akt_id' is not null then
      select a.obyekt_id into v_ob from public.t2_sub_akt a where a.id = (v_j ->> 'sub_akt_id')::bigint and a.kompaniya_id = p_kompaniya_id;
    end if;
  elsif p_tur = 'forma3' and to_regclass('public.t2_forma3_akt') is not null then
    select case when count(distinct a.obyekt_id) = 1 then min(a.obyekt_id) end into v_ob
      from public.t2_forma3_akt b join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = p_kompaniya_id where b.forma3_id = p_id;
  elsif p_tur = 'ombor_kirim' then
    select h.obyekt_id into v_ob from public.t2_qarz_asos a join public.t2_sklad_harakat h on h.id = a.sklad_harakat_id and h.kompaniya_id = p_kompaniya_id
     where a.id = p_id and a.kompaniya_id = p_kompaniya_id;
  end if;
  if v_ob is null and to_regclass('public.t2_shartnoma_bog') is not null then
    select case when count(distinct b.obyekt_id) = 1 then min(b.obyekt_id) end into v_ob
      from public.t2_shartnoma_bog b join public.t2_obyekt o on o.id = b.obyekt_id and o.kompaniya_id = p_kompaniya_id
     where b.shartnoma_id = p_shartnoma_id and b.holat = 'faol';
  end if;
  return jsonb_build_object('kontragent_id', v_kid, 'obyekt_id', v_ob);
end $$;

-- Zachet foizi va uning manbasi (o'qish modellari ekranda ko'rsatadi)
create or replace function public._t2_bux_zachet_foiz(p_shartnoma_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when x.f is null
    then jsonb_build_object('foiz', 100, 'manba', 'SUKUT_100', 'xabar', 'Shartnomada avans zachyot foizi yozilmagan: 100% (ochiq avansdan oshmaydi).')
    else jsonb_build_object('foiz', x.f, 'manba', 'SHARTNOMA', 'xabar', 'Shartnomadagi avans zachyot foizi (ochiq avansdan oshmaydi).') end
  from (select (select (to_jsonb(s) ->> 'avans_zachet_foiz')::numeric from public.t2_shartnoma s where s.id = p_shartnoma_id) as f) x
$$;

-- Avans hisobi bor shartnomalar: qo'llanadigan foiz, sababi va daftardagi ochiq avans
create or replace function public._t2_bux_avans_zachet(p_kompaniya_id bigint, p_shartnoma_ids bigint[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with q as (   -- jurnal bir marta o'qiladi (shartnoma boshiga alohida so'rov emas)
    select p.shartnoma_id,
           coalesce(sum(p.summa) filter (where p.kt_kod = '6310'), 0) - coalesce(sum(p.summa) filter (where p.dt_kod = '6310'), 0) as olingan,
           coalesce(sum(p.summa) filter (where p.dt_kod = '4310'), 0) - coalesce(sum(p.summa) filter (where p.kt_kod = '4310'), 0) as berilgan
      from public.t2_bux_provodka p
     where p.kompaniya_id = p_kompaniya_id and p.shartnoma_id = any (p_shartnoma_ids) and (p.dt_kod in ('4310', '6310') or p.kt_kod in ('4310', '6310'))
     group by p.shartnoma_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('shartnoma_id', s.id, 'shartnoma', s.raqam,
           'ochiq_olingan_avans', coalesce(q.olingan, 0), 'ochiq_berilgan_avans', coalesce(q.berilgan, 0))
         || public._t2_bux_zachet_foiz(s.id) order by s.id), '[]'::jsonb)
    from public.t2_shartnoma s left join q on q.shartnoma_id = s.id
   where s.kompaniya_id = p_kompaniya_id and s.id = any (p_shartnoma_ids)
$$;

-- ---------- 4. «Bo'lishi kerak» to'plami: eski hujjat - eski natija; yangi (yoki qayta o'tkaziladigan) hujjat - avans hisobi + analitika; keyin zachet
do $$ begin
  if to_regprocedure('public._t2_bux_kerak_v3_s4asos(bigint)') is null then
    alter function public._t2_bux_kerak_v3(bigint) rename to _t2_bux_kerak_v3_s4asos;
  end if;
end $$;

create or replace function public._t2_bux_kerak_v4(p_kompaniya_id bigint, p_hammasi_yangi boolean, p_yangi jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_sh text; v_rows jsonb; v_zachet jsonb := '[]'::jsonb; r record;
  v_ak_dt text; v_ak_kt text; v_ac_dt text; v_ac_kt text; v_zk_dt text; v_zk_kt text; v_zc_dt text; v_zc_kt text;
  v_kalit text := ''; v_ochiq numeric := 0; v_z numeric; v_chegara numeric; v_foiz numeric; v_bolak jsonb := '[]'::jsonb;
begin
  v_sh := coalesce((select s.shablon from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), 'pudratchi');
  select max(m.dt_kod) filter (where m.kalit = 'tolov.avans_kirim'), max(m.kt_kod) filter (where m.kalit = 'tolov.avans_kirim'),
         max(m.dt_kod) filter (where m.kalit = 'tolov.avans_chiqim'), max(m.kt_kod) filter (where m.kalit = 'tolov.avans_chiqim'),
         max(m.dt_kod) filter (where m.kalit = 'avans.zachet_kirim'), max(m.kt_kod) filter (where m.kalit = 'avans.zachet_kirim'),
         max(m.dt_kod) filter (where m.kalit = 'avans.zachet_chiqim'), max(m.kt_kod) filter (where m.kalit = 'avans.zachet_chiqim')
    into v_ak_dt, v_ak_kt, v_ac_dt, v_ac_kt, v_zk_dt, v_zk_kt, v_zc_dt, v_zc_kt
    from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.dt_kod is not null and m.kt_kod is not null;

  with b as (
    select e.v, e.n,
           e.v ->> 'manba_tur' in ('forma3', 'tolov', 'ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich')
           and (coalesce(p_hammasi_yangi, false)
                or exists (select 1 from jsonb_array_elements(coalesce(p_yangi, '[]'::jsonb)) y
                            where y ->> 'manba_tur' = e.v ->> 'manba_tur' and y ->> 'manba_id' = e.v ->> 'manba_id')
                or not exists (select 1 from public.t2_bux_eski_qoida z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = e.v ->> 'manba_tur'
                                  and z.manba_id = (e.v ->> 'manba_id')::bigint and z.qayta_vaqt is null)) as yangi
      from jsonb_array_elements(public._t2_bux_kerak_v3_s4asos(p_kompaniya_id)) with ordinality e(v, n)
  ), a as (
    select b.n, b.yangi,
           case
             when b.yangi and t.tur = 'avans' and (v_sh = 'buyurtmachi' or not s.asosiy) and v_ac_dt is not null
               then b.v || jsonb_build_object('dt_kod', v_ac_dt, 'kt_kod', v_ac_kt, 'avans', 'chiqim')
             when b.yangi and t.tur = 'avans' and v_sh <> 'buyurtmachi' and s.asosiy and v_ak_dt is not null
               then b.v || jsonb_build_object('dt_kod', v_ak_dt, 'kt_kod', v_ak_kt, 'avans', 'kirim')
             when b.yangi and t.tur = 'qaytarim' and (v_sh = 'buyurtmachi' or not s.asosiy) and v_ac_dt is not null
               then b.v || jsonb_build_object('qaytarim', 'chiqim')
             when b.yangi and t.tur = 'qaytarim' and v_sh <> 'buyurtmachi' and s.asosiy and v_ak_dt is not null
               then b.v || jsonb_build_object('qaytarim', 'kirim')
             else b.v end as v
      from b
      left join public.t2_tolov t on b.v ->> 'manba_tur' = 'tolov' and t.id = (b.v ->> 'manba_id')::bigint and t.kompaniya_id = p_kompaniya_id
      left join public.t2_shartnoma s on s.id = t.shartnoma_id
  )
  select coalesce(jsonb_agg(
           case when a.yangi and (a.v ->> 'kontragent_id' is null or a.v ->> 'obyekt_id' is null) then
             a.v || (select jsonb_build_object('kontragent_id', coalesce(a.v -> 'kontragent_id', 'null'::jsonb), 'obyekt_id', coalesce(a.v -> 'obyekt_id', 'null'::jsonb))
                       || jsonb_strip_nulls(jsonb_build_object(
                            'kontragent_id', case when a.v ->> 'kontragent_id' is null then x.j -> 'kontragent_id' end,
                            'obyekt_id', case when a.v ->> 'obyekt_id' is null then x.j -> 'obyekt_id' end))
                       from (select public._t2_bux_manba_analitika(p_kompaniya_id, a.v ->> 'manba_tur', (a.v ->> 'manba_id')::bigint, (a.v ->> 'shartnoma_id')::bigint) as j) x)
           else a.v end order by a.n), '[]'::jsonb)
    into v_rows from a;

  -- ZACHET va AVANS QAYTARIMI: shartnoma bo'yicha sana tartibida (bir kunda: avans, qaytarim, hujjat).
  -- Qaytarim avval ochiq avansni kamaytiradi (6310 / 4310), ortig'i odatdagi hisobda qoladi.
  -- Zachet = min(hujjat summasi x avans_zachet_foiz (yozilmagan = 100%), ochiq avans).
  for r in
    with q as (
      select * from jsonb_to_recordset(v_rows) as x(manba_tur text, manba_id bigint, sana date, dt_kod text, kt_kod text, summa numeric,
             kontragent_id bigint, shartnoma_id bigint, obyekt_id bigint, avans text, qaytarim text)
    ), ev as (
      select q.avans as yon, q.shartnoma_id, q.sana, 1 as tartib, q.manba_id, null::bigint as kontragent_id, null::bigint as obyekt_id, sum(q.summa) as jami
        from q where q.avans is not null group by 1, 2, 3, 5
      union all
      select q.qaytarim, q.shartnoma_id, q.sana, 2, q.manba_id, null, null, -sum(q.summa) from q where q.qaytarim is not null group by 1, 2, 3, 5
      union all
      select 'kirim', q.shartnoma_id, q.sana, 3, q.manba_id, q.kontragent_id, q.obyekt_id, sum(q.summa)
        from q where q.manba_tur = 'forma3' and q.dt_kod = v_zk_kt group by 1, 2, 3, 5, 6, 7
      union all
      select 'chiqim', q.shartnoma_id, q.sana, 3, q.manba_id, q.kontragent_id, q.obyekt_id, sum(q.summa)
        from q where q.manba_tur in ('ombor_kirim', 'qarz_yetkazish', 'qarz_ish') and q.kt_kod = v_zc_dt group by 1, 2, 3, 5, 6, 7
    )
    select ev.* from ev where exists (select 1 from q where q.avans = ev.yon and q.shartnoma_id = ev.shartnoma_id)
     order by ev.yon, ev.shartnoma_id, ev.sana, ev.tartib, ev.manba_id
  loop
    if v_kalit <> r.yon || ':' || r.shartnoma_id then v_kalit := r.yon || ':' || r.shartnoma_id; v_ochiq := 0; end if;
    if r.tartib = 1 then v_ochiq := v_ochiq + r.jami; continue; end if;
    if r.jami <= 0 or v_ochiq <= 0 then continue; end if;
    if r.tartib = 2 then
      v_z := least(r.jami, v_ochiq);
      v_bolak := v_bolak || jsonb_build_array(jsonb_build_object('manba_id', r.manba_id, 'yon', r.yon, 'summa', v_z));
    else
      v_foiz := (public._t2_bux_zachet_foiz(r.shartnoma_id) ->> 'foiz')::numeric;
      v_chegara := public._t2_bux_pul_v1(r.jami, v_foiz, 100);
      v_z := least(v_chegara, v_ochiq);
      if v_z <= 0 or (r.yon = 'kirim' and v_zk_dt is null) or (r.yon = 'chiqim' and v_zc_dt is null) then continue; end if;
      v_zachet := v_zachet || jsonb_build_array(jsonb_build_object(
        'manba_tur', case when r.yon = 'kirim' then 'zachet_sotuv' else 'zachet_xarid' end, 'manba_id', r.manba_id, 'qism', 'asosiy', 'sana', r.sana,
        'dt_kod', case when r.yon = 'kirim' then v_zk_dt else v_zc_dt end, 'kt_kod', case when r.yon = 'kirim' then v_zk_kt else v_zc_kt end,
        'summa', v_z, 'kontragent_id', r.kontragent_id, 'shartnoma_id', r.shartnoma_id, 'obyekt_id', r.obyekt_id));
    end if;
    v_ochiq := v_ochiq - v_z;
  end loop;

  if v_bolak <> '[]'::jsonb then
    select coalesce(jsonb_agg(y.v order by e.n, y.k), '[]'::jsonb) into v_rows
      from jsonb_array_elements(v_rows) with ordinality e(v, n)
      left join jsonb_to_recordset(v_bolak) as b(manba_id bigint, yon text, summa numeric)
        on e.v ->> 'manba_tur' = 'tolov' and e.v ->> 'qaytarim' = b.yon and (e.v ->> 'manba_id')::bigint = b.manba_id
      cross join lateral (
        select 1 as k, case when b.summa is null then e.v else e.v || jsonb_build_object('summa', (e.v ->> 'summa')::numeric + b.summa) end as v
         where b.summa is null or (e.v ->> 'summa')::numeric + b.summa <> 0
        union all
        select 2, e.v || jsonb_build_object('summa', -b.summa)
                     || case when b.yon = 'kirim' then jsonb_build_object('kt_kod', v_ak_kt) else jsonb_build_object('dt_kod', v_ac_dt) end
         where b.summa is not null) y;
  end if;
  return v_rows || v_zachet;
end $$;

create or replace function public._t2_bux_kerak_v3(p_kompaniya_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public._t2_bux_kerak_v4(p_kompaniya_id, false, '[]'::jsonb)
$$;

-- «Tushgan pul» ko'rsatkichi olingan avansni ham sanaydi (6310). Matn aniq topilmasa migratsiya to'xtaydi.
do $$
declare v_oid oid; v_def text; v_n integer := 0;
begin
  for v_oid in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
                 and p.prosrc like '%p.kt_kod = ''4010'' and p.manba_tur = ''tolov''%' loop
    v_def := replace(pg_get_functiondef(v_oid), 'p.kt_kod = ''4010'' and p.manba_tur = ''tolov''', 'p.kt_kod in (''4010'', ''6310'') and p.manba_tur = ''tolov''');
    execute v_def; v_n := v_n + 1;
  end loop;
  if v_n = 0 and not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%p.kt_kod in (''4010'', ''6310'') and p.manba_tur = ''tolov''%') then
    raise exception 'PUL_KORINISH: tushgan ifodasi topilmadi';
  end if;
end $$;

-- ---------- 5. Eski hujjatlar: quruq hisobot va alohida qayta o'tkazish buyrug'i
create or replace function public.t2_bux_qayta_otkazish_korish_v1(p_kompaniya_id bigint, p_actor_id bigint, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_res jsonb; v_jami integer;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  with joriy as (
    select * from jsonb_to_recordset(public._t2_bux_kerak_v4(p_kompaniya_id, false, '[]'::jsonb))
      as x(manba_tur text, manba_id bigint, qism text, sana date, dt_kod text, kt_kod text, summa numeric, kontragent_id bigint, shartnoma_id bigint, obyekt_id bigint)
  ), yangi as (
    select * from jsonb_to_recordset(public._t2_bux_kerak_v4(p_kompaniya_id, true, '[]'::jsonb))
      as x(manba_tur text, manba_id bigint, qism text, sana date, dt_kod text, kt_kod text, summa numeric, kontragent_id bigint, shartnoma_id bigint, obyekt_id bigint)
  ), j as (
    select q.manba_tur, q.manba_id, min(q.sana) as sana, jsonb_agg(to_jsonb(q) - 'manba_tur' - 'manba_id' order by q.qism, q.dt_kod, q.kt_kod, q.summa) as rows from joriy q group by 1, 2
  ), y as (
    select q.manba_tur, q.manba_id, min(q.sana) as sana, jsonb_agg(to_jsonb(q) - 'manba_tur' - 'manba_id' order by q.qism, q.dt_kod, q.kt_kod, q.summa) as rows from yangi q group by 1, 2
  ), f as (
    select coalesce(j.manba_tur, y.manba_tur) as manba_tur, coalesce(j.manba_id, y.manba_id) as manba_id, coalesce(j.sana, y.sana) as sana,
           coalesce(j.rows, '[]'::jsonb) as hozir, coalesce(y.rows, '[]'::jsonb) as keyin
      from j full join y on y.manba_tur = j.manba_tur and y.manba_id = j.manba_id
     where j.rows is distinct from y.rows
  ), n as (
    select f.*, row_number() over (order by f.sana, f.manba_tur, f.manba_id) as rn from f
  )
  select count(*), coalesce(jsonb_agg(jsonb_build_object('manba_tur', n.manba_tur, 'manba_id', n.manba_id, 'sana', n.sana,
           'hujjat', public._t2_bux_hujjat_nomi(p_kompaniya_id, n.manba_tur, n.manba_id), 'hozir', n.hozir, 'keyin', n.keyin,
           'eski_qoida', exists (select 1 from public.t2_bux_eski_qoida z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = n.manba_tur and z.manba_id = n.manba_id and z.qayta_vaqt is null),
           'yopiq_oy', exists (select 1 from public.t2_bux_davr d where d.kompaniya_id = p_kompaniya_id and d.holat = 'yopiq' and d.oy = date_trunc('month', n.sana)::date),
           -- shu pulni qo'lda ham yozgan bo'lsa: qayta o'tkazgandan keyin o'sha qo'lda yozuvni storno qilish kerak
           'qolda_dublikat', (select coalesce(jsonb_agg(distinct m.id), '[]'::jsonb) from jsonb_array_elements(n.keyin) e
                                join public.t2_bux_provodka m on m.kompaniya_id = p_kompaniya_id and m.tur = 'qolda' and m.manba_tur = 'qolda' and m.sana = (e ->> 'sana')::date
                                 and m.summa = (e ->> 'summa')::numeric
                                 and ((m.dt_kod = e ->> 'dt_kod' and m.dt_kod in ('5010', '5110', '1010')) or (m.kt_kod = e ->> 'kt_kod' and m.kt_kod in ('5010', '5110', '1010')))
                               where not exists (select 1 from public.t2_bux_provodka s where s.storno_id = m.id)))
           order by n.rn) filter (where n.rn <= least(greatest(coalesce(p_limit, 200), 1), 1000)), '[]'::jsonb)
    into v_jami, v_res from n;
  return jsonb_build_object('ok', true, 'dry', true, 'jami', v_jami, 'hujjatlar', v_res,
    'avans_zachet', public._t2_bux_avans_zachet(p_kompaniya_id, array(select distinct (e ->> 'shartnoma_id')::bigint from jsonb_array_elements(v_res) h, jsonb_array_elements(h -> 'keyin') e
      where e ->> 'shartnoma_id' is not null and (e ->> 'dt_kod' in ('4310', '6310') or e ->> 'kt_kod' in ('4310', '6310')))));
end $$;

create or replace function public.t2_bux_qayta_otkazish_v1(p_actor_id bigint, p_kompaniya_id bigint, p_hujjatlar jsonb, p_dry boolean, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_sync jsonb; v_res jsonb; v_n integer; v_bor integer;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not coalesce(p_dry, true) then
    select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then return v_prev; end if;
  end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.approve');
  if p_hujjatlar is null or jsonb_typeof(p_hujjatlar) <> 'array' or jsonb_array_length(p_hujjatlar) not between 1 and 500 then
    return jsonb_build_object('ok', false, 'code', 'HUJJATLAR_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_sync:' || p_kompaniya_id, 0));
  v_n := jsonb_array_length(p_hujjatlar);
  select count(*) into v_bor from public.t2_bux_eski_qoida z
   where z.kompaniya_id = p_kompaniya_id and z.qayta_vaqt is null
     and exists (select 1 from jsonb_array_elements(p_hujjatlar) e where e ->> 'manba_tur' = z.manba_tur and e ->> 'manba_id' = z.manba_id::text);
  if v_bor <> v_n then return jsonb_build_object('ok', false, 'code', 'HUJJAT_TOPILMADI', 'topildi', v_bor, 'soralgan', v_n); end if;
  if coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true)
     and exists (select 1 from public.t2_bux_provodka p join public.t2_bux_davr d on d.kompaniya_id = p.kompaniya_id and d.holat = 'yopiq' and d.oy = date_trunc('month', p.sana)::date
                  join jsonb_array_elements(p_hujjatlar) e on e ->> 'manba_tur' = p.manba_tur and e ->> 'manba_id' = p.manba_id::text
                 where p.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ', 'xabar', 'Tanlangan hujjatlarning bir qismi yopiq oyda: davrni oching yoki ularni tanlovdan chiqaring.');
  end if;
  if coalesce(p_dry, true) then
    v_sync := public._t2_bux_sync(p_kompaniya_id, p_actor_id, public._t2_bux_turlar(), public._t2_bux_kerak_v4(p_kompaniya_id, false, p_hujjatlar), true);
    return jsonb_build_object('ok', true, 'dry', true, 'hujjat_soni', v_n) || v_sync;
  end if;
  update public.t2_bux_eski_qoida z set qayta_vaqt = now(), qayta_actor = p_actor_id
   where z.kompaniya_id = p_kompaniya_id and z.qayta_vaqt is null
     and exists (select 1 from jsonb_array_elements(p_hujjatlar) e where e ->> 'manba_tur' = z.manba_tur and e ->> 'manba_id' = z.manba_id::text);
  v_sync := public._t2_bux_sync(p_kompaniya_id, p_actor_id, public._t2_bux_turlar(), public._t2_bux_kerak_v3(p_kompaniya_id), false);
  v_res := jsonb_build_object('ok', true, 'dry', false, 'hujjat_soni', v_n) || v_sync;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_qayta_otkazish', 'buxgalteriya', null,
    left(format('hujjat=%s yangi=%s storno=%s royxat=%s', v_n, v_sync ->> 'yangi', v_sync ->> 'storno', p_hujjatlar), 2000), 'actor:' || p_actor_id, null);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_qayta_otkazish_v1', v_res);
  return v_res;
end $$;

-- ---------- 6. Qo'lda yozuv va kassa orderi: dublikat / hisoblanmagan ish haqi ogohlantirishi (p_tasdiq = true bilan o'tadi)
create or replace function public._t2_bux_qolda_ogoh(p_kompaniya_id bigint, p_sana date, p_dt text, p_kt text, p_summa numeric, p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_h constant text[] := array['5010', '5110', '1010']; v_hujjat jsonb; v_qarz numeric;
begin
  if p_summa > 0 and (p_dt = any (v_h) or p_kt = any (v_h)) then
    select jsonb_agg(jsonb_build_object('manba_tur', x.manba_tur, 'manba_id', x.manba_id, 'hujjat', public._t2_bux_hujjat_nomi(p_kompaniya_id, x.manba_tur, x.manba_id)))
      into v_hujjat from (
        select p.manba_tur, p.manba_id from public.t2_bux_provodka p
         where p.kompaniya_id = p_kompaniya_id and p.sana = p_sana and p.manba_tur <> 'qolda' and p.manba_id is not null
           and (p_shartnoma_id is null or p.shartnoma_id is null or p.shartnoma_id = p_shartnoma_id)
         group by p.manba_tur, p.manba_id
        having sum(p.summa) filter (where p.dt_kod = p_dt and p_dt = any (v_h)) = p_summa
            or sum(p.summa) filter (where p.kt_kod = p_kt and p_kt = any (v_h)) = p_summa
            or (bool_or((p.dt_kod = p_dt and p_dt = any (v_h)) or (p.kt_kod = p_kt and p_kt = any (v_h))) and sum(p.summa) = p_summa)
         order by p.manba_tur, p.manba_id limit 5) x;
    if v_hujjat is not null then
      return jsonb_build_object('ok', false, 'code', 'DUBLIKAT_OGOH', 'tasdiq_kerak', true, 'hujjatlar', v_hujjat,
        'xabar', 'Shu sana va summada avtomatik yozuv bor. Bu boshqa operatsiya bo''lsa, tasdiqlang.');
    end if;
  end if;
  if p_summa > 0 and p_dt = '6710' and p_kt in ('5010', '5110', '5210') then
    select coalesce(sum(case when p.kt_kod = '6710' then p.summa when p.dt_kod = '6710' then -p.summa else 0 end), 0) into v_qarz
      from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana <= p_sana and (p.dt_kod = '6710' or p.kt_kod = '6710');
    if v_qarz < p_summa then
      return jsonb_build_object('ok', false, 'code', 'OYLIK_HISOBLANMAGAN', 'tasdiq_kerak', true, 'hisoblangan_qoldiq', v_qarz,
        'xabar', 'Hisoblangan ish haqi qoldig''i to''lovdan kam: oylik hali hisoblanmagan bo''lishi mumkin. Avans bo''lsa, tasdiqlang.');
    end if;
  end if;
  return null;
end $$;

drop function if exists public.t2_bux_qolda_provodka_v1(bigint, bigint, date, text, text, numeric, bigint, bigint, bigint, text, uuid);
create or replace function public.t2_bux_qolda_provodka_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sana date, p_dt_kod text, p_kt_kod text, p_summa numeric,
  p_kontragent_id bigint, p_shartnoma_id bigint, p_obyekt_id bigint, p_izoh text, p_operation_id uuid, p_tasdiq boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_id bigint; v_res jsonb; v_yopiq boolean; v_og jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  if p_sana is null or p_summa is null or p_summa = 0 then return jsonb_build_object('ok', false, 'code', 'SANA_SUMMA'); end if;
  if p_dt_kod is null or p_kt_kod is null or p_dt_kod = p_kt_kod
     or (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (p_dt_kod, p_kt_kod)) <> 2 then
    return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI');
  end if;
  if p_kontragent_id is not null and not exists (select 1 from public.t2_kontragent where id = p_kontragent_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'KONTRAGENT_YOQ'); end if;
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ'); end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  if (p_dt_kod in ('5010', '5110', '1010') or p_kt_kod in ('5010', '5110', '1010')) and length(btrim(coalesce(p_izoh, ''))) < 3 then
    return jsonb_build_object('ok', false, 'code', 'DALIL_KERAK', 'xabar', 'Kassa, bank va ombor yozuvida izohga hujjat raqami yoki sababini yozing.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_sync:' || p_kompaniya_id, 0));
  v_og := public._t2_bux_qolda_ogoh(p_kompaniya_id, p_sana, p_dt_kod, p_kt_kod, p_summa, p_shartnoma_id);
  if v_og is not null and p_tasdiq is not true then return v_og; end if;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
  values (p_kompaniya_id, p_sana, p_dt_kod, p_kt_kod, round(p_summa, 2), p_kontragent_id, p_shartnoma_id, p_obyekt_id, 'qolda', null, 'asosiy', 'qolda',
          nullif(left(btrim(coalesce(p_izoh, '')), 300), ''), p_actor_id)
  returning id into v_id;
  v_yopiq := exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', p_sana)::date);
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_qolda_provodka', 'buxgalteriya', p_obyekt_id,
    format('id=%s', v_id) || coalesce(' tasdiqlangan_ogohlantirish=' || (v_og ->> 'code'), ''), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'yopiq_davr_ogohlantirish', v_yopiq);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_qolda_provodka_v1', v_res);
  return v_res;
end $$;

drop function if exists public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid);
create or replace function public.t2_bux_kassa_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_sana date, p_summa numeric, p_qarshi text, p_kontragent_id bigint, p_shartnoma_id bigint,
                                                      p_obyekt_id bigint, p_asos text, p_operation_id uuid, p_tasdiq boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_kassa text; v_yil integer; v_raqam integer; v_id bigint; v_dt text; v_kt text; v_qoldiq numeric; v_res jsonb; v_og jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  if p_tur is null or p_tur not in ('kirim', 'chiqim') or p_sana is null or p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'KASSA_MAYDON'); end if;
  select coalesce((select m.dt_kod from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'kassa.hisob' and m.dt_kod is not null), '5010') into v_kassa;
  if p_qarshi is null or p_qarshi = v_kassa or (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (v_kassa, p_qarshi)) <> 2 then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
  if (p_kontragent_id is not null and not exists (select 1 from public.t2_kontragent k where k.id = p_kontragent_id and k.kompaniya_id = p_kompaniya_id))
     or (p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id))
     or (p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id)) then return jsonb_build_object('ok', false, 'code', 'ANALITIKA_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_kassa:' || p_kompaniya_id, 0));
  v_dt := case when p_tur = 'kirim' then v_kassa else p_qarshi end; v_kt := case when p_tur = 'kirim' then p_qarshi else v_kassa end;
  v_og := public._t2_bux_qolda_ogoh(p_kompaniya_id, p_sana, v_dt, v_kt, p_summa, p_shartnoma_id);
  if v_og is not null and p_tasdiq is not true then return v_og; end if;
  v_yil := extract(year from p_sana)::integer;
  select coalesce(max(o.raqam), 0) + 1 into v_raqam from public.t2_bux_kassa_order o where o.kompaniya_id = p_kompaniya_id and o.yil = v_yil and o.tur = p_tur;
  insert into public.t2_bux_kassa_order(kompaniya_id, yil, tur, raqam, sana, summa, qarshi_hisob, kontragent_id, shartnoma_id, obyekt_id, asos, aktor_id)
  values (p_kompaniya_id, v_yil, p_tur, v_raqam, p_sana, round(p_summa, 2), p_qarshi, p_kontragent_id, p_shartnoma_id, p_obyekt_id, nullif(left(btrim(coalesce(p_asos, '')), 300), ''), p_actor_id) returning id into v_id;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
  values (p_kompaniya_id, p_sana, v_dt, v_kt, round(p_summa, 2), p_kontragent_id, p_shartnoma_id, p_obyekt_id, 'kassa', v_id, 'asosiy', 'qolda', nullif(left(btrim(coalesce(p_asos, '')), 300), ''), p_actor_id);
  select coalesce(sum(case when p.dt_kod = v_kassa then p.summa when p.kt_kod = v_kassa then -p.summa else 0 end), 0) into v_qoldiq
    from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana <= p_sana;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_kassa_yoz', 'buxgalteriya', p_obyekt_id,
    format('order=%s %s №%s/%s', v_id, p_tur, v_raqam, v_yil) || coalesce(' tasdiqlangan_ogohlantirish=' || (v_og ->> 'code'), ''), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'yil', v_yil, 'raqam', v_raqam, 'tur', p_tur, 'manfiy_qoldiq', v_qoldiq < 0, 'qoldiq', v_qoldiq);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_kassa_yoz_v1', v_res);
  return v_res;
end $$;

-- ---------- 7. Akt sverka va F-3 <-> daftar: ma'lumot yo'q bo'lsa «tekshirib bo'lmadi» (0 farq emas)
do $$ begin
  if to_regprocedure('public._t2_bux_sverka_asos_v1(bigint,bigint,bigint,date,date)') is null then
    alter function public.t2_bux_sverka_v1(bigint, bigint, bigint, date, date) rename to _t2_bux_sverka_asos_v1;
  end if;
  if to_regprocedure('public._t2_bux_pnl_tenglik_asos_v1(bigint,bigint,date,date,bigint[])') is null then
    alter function public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]) rename to _t2_bux_pnl_tenglik_asos_v1;
  end if;
end $$;

create or replace function public.t2_bux_sverka_v1(p_kompaniya_id bigint, p_actor_id bigint, p_qarshi_kompaniya_id bigint, p_dan date default null, p_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  r := public._t2_bux_sverka_asos_v1(p_kompaniya_id, p_actor_id, p_qarshi_kompaniya_id, p_dan, p_gacha);
  if r ->> 'ok' is distinct from 'true' then return r; end if;
  if jsonb_array_length(r -> 'ogohlantirish') > 0 then
    return r || jsonb_build_object('holat', 'tekshirib_bolmadi', 'sabab', r -> 'ogohlantirish', 'farq', null, 'farqli_soni', null,
      'ochilish_men', case when r -> 'ogohlantirish' ? 'MENING_KONTRAGENTIM_YOQ' then null else r -> 'ochilish_men' end,
      'yopilish_men', case when r -> 'ogohlantirish' ? 'MENING_KONTRAGENTIM_YOQ' then null else r -> 'yopilish_men' end,
      'ochilish_ular', case when r -> 'ogohlantirish' ? 'QARSHI_TOMONDA_KONTRAGENT_YOQ' then null else r -> 'ochilish_ular' end,
      'yopilish_ular', case when r -> 'ogohlantirish' ? 'QARSHI_TOMONDA_KONTRAGENT_YOQ' then null else r -> 'yopilish_ular' end);
  end if;
  return r || jsonb_build_object('holat', case when (r ->> 'farqli_soni')::int = 0 and (r ->> 'farq')::numeric = 0 then 'mos' else 'farq' end, 'sabab', '[]'::jsonb);
end $$;

create or replace function public.t2_bux_pnl_tenglik_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null, p_obyekt_ids bigint[] default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  r := public._t2_bux_pnl_tenglik_asos_v1(p_kompaniya_id, p_actor_id, p_dan, p_gacha, p_obyekt_ids);
  if r ->> 'ok' is distinct from 'true' or (r #>> '{f3,soni}')::int > 0 then return r; end if;
  return r || jsonb_build_object('mos', false, 'holat', 'tekshirib_bolmadi', 'sabab', 'F3_YOQ',
    'f3', (r -> 'f3') || jsonb_build_object('holat', 'tekshirib_bolmadi', 'sabab', 'F3_YOQ', 'mos', null, 'farq', null, 'manba', null, 'daftar', null),
    'f2', (r -> 'f2') || jsonb_build_object('holat', 'tekshirib_bolmadi', 'sabab', 'F3_YOQ', 'mos', null, 'farq', null));
end $$;

-- O'z daftaridan akt sverka: bitta kontragent, davr. Zachet (ikki tomoni ham hisob-kitob hisobi) aylanmaga qo'shilmaydi - qoldiqni o'zgartirmaydi.
create or replace function public.t2_bux_akt_sverka_v1(p_kompaniya_id bigint, p_actor_id bigint, p_kontragent_id bigint, p_dan date default null, p_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_dan date := coalesce(p_dan, date_trunc('year', current_date)::date); v_gacha date := coalesce(p_gacha, current_date);
  v_h constant text[] := array['4010', '4310', '6010', '6310']; v_nom text; v_och numeric; v_q jsonb; v_dt numeric; v_kt numeric;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  select k.nom into v_nom from public.t2_kontragent k where k.id = p_kontragent_id and k.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'KONTRAGENT_YOQ'); end if;
  if v_dan > v_gacha then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if not exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.kontragent_id = p_kontragent_id and p.sana <= v_gacha
                   and (p.dt_kod = any (v_h) or p.kt_kod = any (v_h))) then
    return jsonb_build_object('ok', true, 'holat', 'tekshirib_bolmadi', 'sabab', 'YOZUV_YOQ', 'kontragent', v_nom, 'dan', v_dan, 'gacha', v_gacha,
      'ochilish', null, 'aylanma_dt', null, 'aylanma_kt', null, 'yopilish', null, 'hujjatlar', '[]'::jsonb, 'avans_zachet', '[]'::jsonb);
  end if;
  v_och := public._t2_bux_sverka_ochilish(p_kompaniya_id, p_kontragent_id, v_dan);
  select coalesce(jsonb_agg(jsonb_build_object('sana', g.sana, 'manba_tur', g.manba_tur, 'manba_id', g.manba_id,
           'hujjat', coalesce(public._t2_bux_hujjat_nomi(p_kompaniya_id, g.manba_tur, g.manba_id), g.izoh), 'dt', g.dt, 'kt', g.kt) order by g.sana, g.manba_tur, g.manba_id), '[]'::jsonb),
         coalesce(sum(g.dt), 0), coalesce(sum(g.kt), 0)
    into v_q, v_dt, v_kt from (
      select p.manba_tur, p.manba_id, min(p.sana) as sana, min(p.izoh) as izoh,
             coalesce(sum(p.summa) filter (where p.dt_kod = any (v_h)), 0) as dt, coalesce(sum(p.summa) filter (where p.kt_kod = any (v_h)), 0) as kt
        from public.t2_bux_provodka p
       where p.kompaniya_id = p_kompaniya_id and p.kontragent_id = p_kontragent_id and p.sana between v_dan and v_gacha
         and ((p.dt_kod = any (v_h)) <> (p.kt_kod = any (v_h)))
       group by p.manba_tur, p.manba_id, case when p.manba_id is null then p.id end) g
   where g.dt <> 0 or g.kt <> 0;
  return jsonb_build_object('ok', true, 'holat', 'hisoblandi', 'kontragent', v_nom, 'kontragent_id', p_kontragent_id, 'dan', v_dan, 'gacha', v_gacha,
    'ochilish', v_och, 'aylanma_dt', v_dt, 'aylanma_kt', v_kt, 'yopilish', v_och + v_dt - v_kt, 'hujjatlar', v_q,
    'avans_zachet', public._t2_bux_avans_zachet(p_kompaniya_id, array(select distinct p.shartnoma_id from public.t2_bux_provodka p
      where p.kompaniya_id = p_kompaniya_id and p.kontragent_id = p_kontragent_id and p.shartnoma_id is not null and (p.dt_kod in ('4310', '6310') or p.kt_kod in ('4310', '6310')))));
end $$;

-- ---------- 8. Balans: 4010 ning kredit qoldig'i passivda, 6710 ning debet qoldig'i aktivda (manfiy son emas)
create or replace function public._t2_bux_balans_tasnif(p_kompaniya_id bigint, p_gacha date, p_net jsonb, p_hisoblar text[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_net jsonb := p_net; v_k numeric; v_d numeric;
begin
  -- 4010: kontragent kesimida kredit (olingan ortiqcha/avans) qoldiqlar; manfiy son
  select coalesce(sum(x.s) filter (where x.s < 0), 0) into v_k from (
    select a.k, sum(a.d) as s from (
      select coalesce(p.kontragent_id, 0) as k, p.summa as d from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana <= p_gacha and p.dt_kod = '4010'
      union all
      select coalesce(p.kontragent_id, 0), -p.summa from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana <= p_gacha and p.kt_kod = '4010') a
     group by a.k) x;
  if v_k <> 0 and '6310' = any (p_hisoblar) then
    v_net := v_net || jsonb_build_object('4010', coalesce((v_net ->> '4010')::numeric, 0) - v_k, '6310', coalesce((v_net ->> '6310')::numeric, 0) + v_k);
  end if;
  -- 6710: debet qoldiq (ortiqcha to'langan) aktivga
  v_d := greatest(coalesce((v_net ->> '6710')::numeric, 0), 0);
  if v_d <> 0 and '4410' = any (p_hisoblar) then
    v_net := v_net || jsonb_build_object('6710', 0, '4410', coalesce((v_net ->> '4410')::numeric, 0) + v_d);
  end if;
  return v_net;
end $$;

create or replace function public.t2_bux_hisobot_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null, p_forma text default 'balans')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_forma text := coalesce(p_forma, 'balans'); v_dan date := coalesce(p_dan, date '1900-01-01'); v_gacha date := coalesce(p_gacha, current_date);
        v_oz boolean; v_net jsonb; v_val jsonb := '{}'::jsonb; v_q jsonb := '[]'::jsonb; v_x numeric; r record; v_xar text[]; v_map text[] := array[]::text[]; v_tek numeric;
        v_hisoblar text[];
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if v_forma not in ('balans', 'foyda_zarar') then return jsonb_build_object('ok', false, 'code', 'FORMA_NOTOGRI'); end if;
  v_oz := exists (select 1 from public.t2_bux_hisobot_qator q where q.kompaniya_id = p_kompaniya_id and q.forma = v_forma);
  select coalesce(jsonb_object_agg(z.kod, z.net), '{}'::jsonb) into v_net from (
    select a.kod, sum(a.d) as net from (
      select pr.dt_kod as kod, pr.summa as d from public.t2_bux_provodka pr
       where pr.kompaniya_id = p_kompaniya_id and pr.sana <= v_gacha and (v_forma = 'balans' or pr.sana >= v_dan)
      union all
      select pr.kt_kod, -pr.summa from public.t2_bux_provodka pr
       where pr.kompaniya_id = p_kompaniya_id and pr.sana <= v_gacha and (v_forma = 'balans' or pr.sana >= v_dan)
    ) a group by a.kod) z;
  if v_forma = 'balans' then
    select coalesce(array_agg(h), array[]::text[]) into v_hisoblar from public.t2_bux_hisobot_qator q cross join lateral unnest(q.hisoblar) h
     where q.forma = v_forma and q.tur = 'hisob' and ((v_oz and q.kompaniya_id = p_kompaniya_id) or (not v_oz and q.kompaniya_id is null));
    v_net := public._t2_bux_balans_tasnif(p_kompaniya_id, v_gacha, v_net, v_hisoblar);
  end if;
  for r in select * from public.t2_bux_hisobot_qator q
            where q.forma = v_forma and ((v_oz and q.kompaniya_id = p_kompaniya_id) or (not v_oz and q.kompaniya_id is null)) order by q.tartib loop
    if r.tur = 'hisob' then
      v_x := r.ishora * coalesce((select sum((v_net ->> h)::numeric) from unnest(r.hisoblar) h), 0);
      v_map := v_map || r.hisoblar;
    else
      v_x := coalesce((select sum((v_val ->> c)::numeric) from unnest(r.jami_kodlar) c), 0);
    end if;
    v_val := v_val || jsonb_build_object(r.kod, v_x);
    v_q := v_q || jsonb_build_array(jsonb_build_object('kod', r.kod, 'nom_uz', r.nom_uz, 'nom_ru', r.nom_ru, 'tur', r.tur, 'hisoblar', to_jsonb(r.hisoblar),
                                    'summa', v_x, 'tekshirilsin', r.tekshirilsin,
                                    'tartib', r.tartib, 'jami_kodlar', to_jsonb(r.jami_kodlar), 'ishora', r.ishora));
  end loop;
  select coalesce(array_agg(e.key order by e.key), array[]::text[]) into v_xar from jsonb_each_text(v_net) e where e.value::numeric <> 0 and not (e.key = any (v_map));
  if v_forma = 'balans' and v_val ? 'A_JAMI' and v_val ? 'P_JAMI' then v_tek := (v_val ->> 'A_JAMI')::numeric - (v_val ->> 'P_JAMI')::numeric; end if;
  return jsonb_build_object('ok', true, 'manba', 'jurnal', 'forma', v_forma, 'dan', case when v_forma = 'balans' then null else v_dan end, 'gacha', v_gacha,
    'oz_xarita', v_oz, 'qatorlar', v_q, 'xaritalanmagan', to_jsonb(v_xar), 'tekshiruv', v_tek);
end $$;

-- ---------- 9. Fakturalanmagan ishlar (o'qish; F-3 / ESF YARATILMAYDI). Summa - hisob yadrosi paketi, yangi formula yo'q.
create or replace function public.t2_bux_fakturalanmagan_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  with a as materialized (
    select a.id, a.obyekt_id,
           coalesce(a.shartnoma_id, (select case when count(*) = 1 then min(b.shartnoma_id) end from public.t2_shartnoma_bog b where b.obyekt_id = a.obyekt_id and b.holat = 'faol')) as shartnoma_id,
           exists (select 1 from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                    where fa.akt_id = a.id and f.kompaniya_id = p_kompaniya_id and f.holat <> 'bekor' and f.manba = 'sotuv') as f3_bor
      from public.t2_akt a
     where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and coalesce(to_jsonb(a) ->> 'lifecycle_status', '') not in ('cancelled', 'superseded')
  ), g as (
    select a.shartnoma_id, a.obyekt_id, count(*) as f2_soni, count(*) filter (where a.f3_bor) as fakturalangan_soni,
           array_agg(a.id order by a.id) as hammasi, array_agg(a.id order by a.id) filter (where not a.f3_bor) as ochiq
      from a group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'shartnoma_id', g.shartnoma_id, 'shartnoma', s.raqam, 'obyekt_id', g.obyekt_id, 'obyekt', o.nom, 'avans_zachet', case when g.shartnoma_id is null then null else public._t2_bux_zachet_foiz(g.shartnoma_id) end,
           'f2_soni', g.f2_soni, 'fakturalangan_soni', g.fakturalangan_soni, 'fakturalanmagan_soni', coalesce(cardinality(g.ochiq), 0),
           'f2_tasdiqlangan', (select p.paket from public._t2_summa_paket_v1(array[g.obyekt_id], 'aktlar', g.hammasi) p limit 1),
           'fakturalanmagan', case when g.ochiq is null then null else (select p.paket from public._t2_summa_paket_v1(array[g.obyekt_id], 'aktlar', g.ochiq) p limit 1) end,
           'f3_soni', (select count(*) from public.t2_forma3 f where f.kompaniya_id = p_kompaniya_id and f.holat <> 'bekor' and f.manba = 'sotuv' and f.shartnoma_id = g.shartnoma_id and f.obyekt_id = g.obyekt_id),
           'f3_qqs_bilan', (select sum(f.sotuv_summa) from public.t2_forma3 f where f.kompaniya_id = p_kompaniya_id and f.holat <> 'bekor' and f.manba = 'sotuv' and f.shartnoma_id = g.shartnoma_id and f.obyekt_id = g.obyekt_id))
           order by o.nom, g.obyekt_id), '[]'::jsonb)
    into v_q from g
    left join public.t2_shartnoma s on s.id = g.shartnoma_id and s.kompaniya_id = p_kompaniya_id
    left join public.t2_obyekt o on o.id = g.obyekt_id and o.kompaniya_id = p_kompaniya_id;
  return jsonb_build_object('ok', true, 'qatorlar', v_q);
end $$;

-- Keshli o'ram (AGENTS §7): yadro hisobi manba o'zgarmaguncha qayta yurmaydi; ruxsat har doim keshdan oldin.
create or replace function public.t2_kesh_bux_fakturalanmagan_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz; v_kalit text := 'k=' || p_kompaniya_id;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, 0, '', null,
    (select md5(p.prosrc) from pg_proc p where p.oid = 'public.t2_bux_fakturalanmagan_v1(bigint,bigint)'::regprocedure));
  v_r := public._t2_kesh_ol('bux_faktura', 0, v_kalit, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_bux_fakturalanmagan_v1(p_kompaniya_id, p_actor_id);
  if v_r ->> 'ok' = 'true' then
    perform public._t2_kesh_yoz('bux_faktura', p_kompaniya_id, 0, v_kalit, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $$;
revoke all on function public.t2_kesh_bux_fakturalanmagan_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_kesh_bux_fakturalanmagan_v1(bigint, bigint) to service_role;

-- ---------- 9a. Bank ko'chirmasidan qabul: buxgalter to'lovni «avans» deb belgilaydi (p_avans). Matn langari topilmasa migratsiya to'xtaydi.
do $p$
declare d text;
begin
  if to_regprocedure('public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid,boolean)') is null then
    d := pg_get_functiondef('public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid)'::regprocedure);
    if position('p_operation_id uuid)' in d) = 0 or position('v_tur := ''tolov'';' in d) = 0 or position('if v_tid is null then' in d) = 0 then
      raise exception 'BANK_AVANS: langar topilmadi';
    end if;
    d := replace(d, 'p_operation_id uuid)', 'p_operation_id uuid, p_avans boolean DEFAULT false)');
    d := replace(d, 'v_tur := ''tolov'';', 'v_tur := case when p_avans is true then ''avans'' else ''tolov'' end;');
    d := replace(d, 'if v_tid is null then',
      'if v_tid is not null and p_avans is true and (select t.tur from public.t2_tolov t where t.id = v_tid) is distinct from ''avans'' then return jsonb_build_object(''ok'', false, ''code'', ''TOLOV_AVANS_EMAS'', ''tolov_id'', v_tid, ''xabar'', ''Bu to''''lov avval boshqa tur bilan yozilgan: avval to''''lov turini o''''zgartiring.''); end if;'
      || chr(10) || '    if v_tid is null then');
    drop function public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid);
    execute d;
  end if;
end $p$;
revoke all on function public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid, boolean) from public, anon, authenticated;
grant execute on function public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid, boolean) to service_role;

-- ---------- 10. Ruxsatlar
revoke all on function public._t2_bux_turlar(), public._t2_bux_hujjat_nomi(bigint, text, bigint), public._t2_bux_manba_analitika(bigint, text, bigint, bigint),
  public._t2_bux_kerak_v4(bigint, boolean, jsonb), public._t2_bux_kerak_v3(bigint), public._t2_bux_qolda_ogoh(bigint, date, text, text, numeric, bigint),
  public._t2_bux_sverka_asos_v1(bigint, bigint, bigint, date, date), public._t2_bux_pnl_tenglik_asos_v1(bigint, bigint, date, date, bigint[]),
  public._t2_bux_balans_tasnif(bigint, date, jsonb, text[]), public._t2_bux_zachet_foiz(bigint), public._t2_bux_avans_zachet(bigint, bigint[]),
  public.t2_bux_qayta_otkazish_korish_v1(bigint, bigint, integer), public.t2_bux_qayta_otkazish_v1(bigint, bigint, jsonb, boolean, uuid),
  public.t2_bux_qolda_provodka_v1(bigint, bigint, date, text, text, numeric, bigint, bigint, bigint, text, uuid, boolean),
  public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean),
  public.t2_bux_sverka_v1(bigint, bigint, bigint, date, date), public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]),
  public.t2_bux_akt_sverka_v1(bigint, bigint, bigint, date, date), public.t2_bux_hisobot_v1(bigint, bigint, date, date, text),
  public.t2_bux_fakturalanmagan_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_bux_qayta_otkazish_korish_v1(bigint, bigint, integer), public.t2_bux_qayta_otkazish_v1(bigint, bigint, jsonb, boolean, uuid),
  public.t2_bux_qolda_provodka_v1(bigint, bigint, date, text, text, numeric, bigint, bigint, bigint, text, uuid, boolean),
  public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean),
  public.t2_bux_sverka_v1(bigint, bigint, bigint, date, date), public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]),
  public.t2_bux_akt_sverka_v1(bigint, bigint, bigint, date, date), public.t2_bux_hisobot_v1(bigint, bigint, date, date, text),
  public.t2_bux_fakturalanmagan_v1(bigint, bigint) to service_role;

commit;
