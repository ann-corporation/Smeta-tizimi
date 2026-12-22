-- 20270212015600_t2_pto_qarz_nazorat_v1 — PTO nazorati: shubhali juft fakt, hujjat qarzi, obyekt sinonimlari, akt <-> fakt teskari tekshiruv.
-- Hisob FAQAT O'QIYDI: mavjud fakt/akt/smeta ma'lumoti O'ZGARMAYDI, pul hisobi YO'Q. Yangi ma'lumot faqat ikki yangi jadvalda:
--   t2_juft_fakt_belgi  — «to'g'ri, ikkalasi ham bajarilgan» belgisi (izoh bilan); fakt o'zgarsa belgi eskiradi va juft qayta so'raladi.
--   t2_obyekt_sinonim   — obyektning hujjatlardagi boshqa nomlari (importda va qidiruvda TAKLIF; tasdiqni odam beradi).
-- Og'ir hisob bir marta: mavjud t2_hisob_kesh / _t2_hisob_versiya_v1; faqat o'zgargan obyekt qayta hisoblanadi (vaqt byudjeti bilan).
-- Tegishli: PTO talablari S-06..S-09. Rollback: 20270212015600_t2_pto_qarz_nazorat_v1.rollback.sql.
begin;

-- ---------- 1) yangi jadvallar ----------
create table if not exists public.t2_juft_fakt_belgi (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  qator_a bigint not null,
  qator_b bigint not null check (qator_b > qator_a),
  hajm numeric not null,
  izoh text not null check (btrim(izoh) <> '' and length(izoh) <= 500),
  actor_id bigint not null,
  operation_id uuid,
  yaratildi timestamptz not null default now(),
  unique (qator_a, qator_b)
);
create index if not exists t2_juft_fakt_belgi_obyekt_ix on public.t2_juft_fakt_belgi (obyekt_id);

create table if not exists public.t2_obyekt_sinonim (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  nom text not null check (btrim(nom) <> '' and length(nom) <= 200),
  nom_kalit text not null,
  actor_id bigint not null,
  operation_id uuid,
  yaratildi timestamptz not null default now(),
  unique (obyekt_id, nom_kalit)
);
create index if not exists t2_obyekt_sinonim_komp_ix on public.t2_obyekt_sinonim (kompaniya_id);

alter table public.t2_juft_fakt_belgi enable row level security;
alter table public.t2_obyekt_sinonim enable row level security;
revoke all on table public.t2_juft_fakt_belgi, public.t2_obyekt_sinonim from public, anon, authenticated;
grant select, insert, update, delete on public.t2_juft_fakt_belgi, public.t2_obyekt_sinonim to service_role;

-- ---------- 2) bitta obyekt hisobi (ichki, faqat o'qish) ----------
create or replace function public._t2_pto_qarz_hisob_v1(p_obyekt_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
with akt as (
  select a.id, a.raqam, a.tur, a.sana, a.holat, a.ish_nomi,
         (a.holat = 'yangi' and coalesce(a.izoh, '') ~* '^\s*avto\s*:') as avto,
         exists (select 1 from public.t2_aosr_fayl f where f.aosr_id = a.id and f.tur = 'skan') as skan,
         exists (select 1 from public.t2_aosr_fayl f where f.aosr_id = a.id and f.imzolangan) as imzo_fayl,
         exists (select 1 from public.t2_aosr_ijro_bog i where i.aosr_id = a.id) as sxema,
         exists (select 1 from public.t2_aosr_bog g where g.aosr_id = a.id) as boglangan
    from public.t2_aosr a
   where a.obyekt_id = p_obyekt_id and a.holat <> 'bekor'
),
q as materialized (
  select h.qator_id, h.ota_id, h.tur, h.kod, h.nom, h.birlik, h.fakt_hajm
    from public.t2_qator_holat h
   where h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol'
),
bog as (
  select g.qator_id, g.aosr_id, g.hajm from public.t2_aosr_bog g join akt on akt.id = g.aosr_id
),
-- yashirin ish + fakt > 0: AOSR kerak bo'lgan ishlar
kerak as (
  select q.qator_id, q.kod, q.nom, q.birlik, q.fakt_hajm,
         (select count(*) from bog where bog.qator_id = q.qator_id) as akt_soni,
         (select case when count(*) = 0 or count(*) filter (where bog.hajm is null) > 0 then null else sum(bog.hajm) end from bog where bog.qator_id = q.qator_id) as akt_hajm
    from q
   where q.tur = 'bl' and coalesce(q.fakt_hajm, 0) > 0 and public.t2_yashirin_mi(q.nom)
),
-- fakt bor, akt yo'q
fay as (select qator_id, kod, nom, birlik, fakt_hajm from kerak where akt_soni = 0),
obyekt_fakt as (select exists (select 1 from q where coalesce(q.fakt_hajm, 0) > 0) as bor),
-- akt bor, fakt yo'q: bog'langan qatorda fakt yo'q; obyektda umuman fakt bo'lmasa — bog'lanmagan aktlar ham
afy as (
  select akt.id as akt_id, akt.raqam, akt.sana, akt.ish_nomi, q.qator_id, q.nom as qator_nom, q.birlik
    from bog join akt on akt.id = bog.aosr_id join q on q.qator_id = bog.qator_id
   where coalesce(q.fakt_hajm, 0) <= 0
  union all
  select akt.id, akt.raqam, akt.sana, akt.ish_nomi, null::bigint, null::text, null::text
    from akt where not akt.boglangan and akt.tur = 'aosr' and not (select bor from obyekt_fakt)
),
-- shubhali juft: ish (bl) va ishga tegishli bo'lmagan mustaqil uskuna/material qatorlari
fq as (
  select q.qator_id, q.kod, q.nom, round(q.fakt_hajm, 6) as hajm, q.birlik,
         lower(regexp_replace(coalesce(q.birlik, ''), '\s', '', 'g')) as bk,
         public._t2_aosr_tok_v1(q.nom) as tk,
         lower(regexp_replace(btrim(coalesce(q.nom, '')), '\s+', ' ', 'g')) as nk
    from q
   where coalesce(q.fakt_hajm, 0) > 0
     and (q.tur = 'bl' or (q.tur in ('ob', 'mat') and not exists (select 1 from q p where p.qator_id = q.ota_id and p.tur = 'bl')))
),
juft as (
  select a.qator_id as a_id, b.qator_id as b_id, a.kod as a_kod, b.kod as b_kod, a.nom as a_nom, b.nom as b_nom, a.birlik, a.hajm,
         case when a.nk = b.nk and a.nk <> '' then 1::numeric
              else round((select count(*) from unnest(a.tk) x where x = any (b.tk))::numeric
                         / nullif((select count(*) from (select unnest(a.tk) union select unnest(b.tk)) u), 0), 3)
         end as oxshash
    from fq a join fq b on b.bk = a.bk and b.hajm = a.hajm and b.qator_id > a.qator_id
),
jf as (select * from juft where oxshash >= 0.6),
sn as (
  select count(*) as jami,
         count(*) filter (where sana is null) as sanasiz,
         count(*) filter (where not imzo_fayl and holat not in ('qogoz', 'tasdiqlangan')) as imzosiz,
         count(*) filter (where not skan) as skansiz,
         count(*) filter (where avto) as avto,
         count(*) filter (where not sxema) as sxemasiz,
         tur
    from akt group by tur
),
lab as (
  select count(*) as jami, count(*) filter (where sana is null) as sanasiz,
         count(*) filter (where coalesce(btrim(fayl_document_id), '') = '') as skansiz
    from public.t2_lab_protokol where obyekt_id = p_obyekt_id and holat = 'faol'
),
-- hujjat qarzi qatorlari. NULL = tizim bilmaydi (0 emas).
hj as (
  select 1 as t, jsonb_build_object('tur', 'aosr',
           'kerak', (select count(*) from kerak),
           'bor', coalesce((select jami from sn where tur = 'aosr'), 0),
           'yoq', (select count(*) from kerak where akt_soni = 0),
           'qisman', (select count(*) from kerak where akt_soni > 0 and akt_hajm is not null and akt_hajm < fakt_hajm - 0.0005),
           'sanasiz', coalesce((select sanasiz from sn where tur = 'aosr'), 0),
           'imzosiz', coalesce((select imzosiz from sn where tur = 'aosr'), 0),
           'skansiz', coalesce((select skansiz from sn where tur = 'aosr'), 0),
           'avto', coalesce((select avto from sn where tur = 'aosr'), 0)) as j
  union all
  select 2, jsonb_build_object('tur', k.tur, 'kerak', null, 'bor', coalesce(s.jami, 0), 'yoq', null, 'sanasiz', coalesce(s.sanasiz, 0),
           'imzosiz', coalesce(s.imzosiz, 0), 'skansiz', coalesce(s.skansiz, 0), 'avto', coalesce(s.avto, 0))
    from (values ('oraliq_qabul'), ('sinov')) k(tur) left join sn s on s.tur = k.tur
  union all
  select 3, jsonb_build_object('tur', 'ijro_sxema',
           'kerak', coalesce((select jami from sn where tur = 'aosr'), 0),
           'bor', coalesce((select jami - sxemasiz from sn where tur = 'aosr'), 0),
           'yoq', coalesce((select sxemasiz from sn where tur = 'aosr'), 0),
           'sanasiz', null, 'imzosiz', null, 'skansiz', null)
  union all
  select 4, jsonb_build_object('tur', 'laboratoriya', 'kerak', null, 'bor', (select jami from lab), 'yoq', null,
           'sanasiz', (select sanasiz from lab), 'imzosiz', null, 'skansiz', (select skansiz from lab))
)
select jsonb_build_object(
  'obyekt_id', p_obyekt_id, 'hisoblandi', now(),
  'hujjatlar', (select jsonb_agg(j order by t, j->>'tur') from hj),
  'juft_soni', (select count(*) from jf),
  'juftlar', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from jf order by oxshash desc, a_id, b_id limit 80) x), '[]'::jsonb),
  'fakt_akt_yoq_soni', (select count(*) from fay),
  'fakt_akt_yoq', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from fay order by qator_id limit 80) x), '[]'::jsonb),
  'akt_fakt_yoq_soni', (select count(*) from afy),
  'akt_fakt_yoq', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from afy order by akt_id, qator_id limit 80) x), '[]'::jsonb),
  'boglanmagan_akt_soni', (select count(*) from akt where not boglangan and tur = 'aosr'))
$fn$;
revoke all on function public._t2_pto_qarz_hisob_v1(bigint) from public, anon, authenticated;

-- Belgilar o'qishda qo'llanadi (kesh qayta hisoblanmaydi). Hajm o'zgargan bo'lsa belgi amal qilmaydi.
create or replace function public._t2_pto_qarz_belgi_v1(p_natija jsonb, p_obyekt_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with x as (
    select e.j, e.n, b.izoh, b.id as belgi_id, b.yaratildi
      from jsonb_array_elements(p_natija->'juftlar') with ordinality e(j, n)
      left join public.t2_juft_fakt_belgi b on b.obyekt_id = p_obyekt_id and b.qator_a = (e.j->>'a_id')::bigint
           and b.qator_b = (e.j->>'b_id')::bigint and b.hajm = (e.j->>'hajm')::numeric)
  select p_natija
    || jsonb_build_object(
         'juftlar', coalesce((select jsonb_agg(j order by n) from x where belgi_id is null), '[]'::jsonb),
         'belgilangan', coalesce((select jsonb_agg(j || jsonb_build_object('izoh', izoh, 'belgilandi', yaratildi) order by n) from x where belgi_id is not null), '[]'::jsonb),
         'juft_soni', (p_natija->>'juft_soni')::integer - (select count(*) from x where belgi_id is not null))
$$;
revoke all on function public._t2_pto_qarz_belgi_v1(jsonb, bigint) from public, anon, authenticated;

-- ---------- 3) kompaniya: bir marta hisoblanadi, faqat o'zgargan obyekt qayta ----------
create or replace function public.t2_kesh_pto_qarz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null, p_byudjet_s integer default 12)
returns jsonb language plpgsql volatile security definer
set search_path = public, pg_temp
set statement_timeout = '25s'
as $$
declare
  v_kod text; v_qosh text; v_ver text; v_n jsonb; v_o record; v_t0 timestamptz := clock_timestamp(); v_t1 timestamptz;
  v_list jsonb := '[]'::jsonb; v_juft jsonb := '[]'::jsonb; v_fay jsonb := '[]'::jsonb; v_afy jsonb := '[]'::jsonb; v_bel jsonb := '[]'::jsonb;
  v_hisoblanmoqda integer := 0; v_natija jsonb := null;
  v_byudjet integer := least(greatest(coalesce(p_byudjet_s, 12), 1), 20);
begin
  if p_kompaniya_id is null or p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);                 -- ruxsat HAR DOIM keshdan oldin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_TOPILMADI');
  end if;
  v_kod := md5(public._t2_hisob_kod_v1() || '|' || (select string_agg(md5(p.prosrc), ',' order by p.proname) from pg_proc p
                 where p.pronamespace = 'public'::regnamespace and p.proname in ('_t2_pto_qarz_hisob_v1', '_t2_aosr_tok_v1', 't2_yashirin_mi')));
  for v_o in
    select o.id, o.nom from public.t2_obyekt o
     where o.kompaniya_id = p_kompaniya_id and o.holat is distinct from 'bekor' and (p_obyekt_id is null or o.id = p_obyekt_id)
     order by o.id
  loop
    -- F0 jurnali qamramagan manbalar versiyaga qo'shiladi
    select md5(concat_ws('|',
      (select string_agg(concat_ws(':', a.id, a.tur, a.holat, a.sana, a.raqam, a.izoh, a.ish_nomi), ',' order by a.id) from public.t2_aosr a where a.obyekt_id = v_o.id),
      (select string_agg(concat_ws(':', g.aosr_id, g.qator_id, g.hajm), ',' order by g.aosr_id, g.qator_id)
         from public.t2_aosr_bog g join public.t2_aosr a on a.id = g.aosr_id where a.obyekt_id = v_o.id),
      (select string_agg(concat_ws(':', f.id, f.tur, f.imzolangan), ',' order by f.id)
         from public.t2_aosr_fayl f join public.t2_aosr a on a.id = f.aosr_id where a.obyekt_id = v_o.id),
      (select concat_ws(':', count(*), max(i.id)) from public.t2_aosr_ijro_bog i join public.t2_aosr a on a.id = i.aosr_id where a.obyekt_id = v_o.id),
      (select concat_ws(':', count(*), max(l.id), sum(l.versiya)) from public.t2_lab_protokol l where l.obyekt_id = v_o.id))) into v_qosh;
    v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, v_o.id, v_kod, null, v_qosh);
    v_n := public._t2_kesh_ol('pto_qarz', v_o.id, '', v_ver);
    if v_n is null then
      if extract(epoch from clock_timestamp() - v_t0) > v_byudjet then
        v_hisoblanmoqda := v_hisoblanmoqda + 1;
        v_list := v_list || jsonb_build_array(jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom, 'holat', 'hisoblanmoqda'));
        continue;
      end if;
      v_t1 := clock_timestamp();
      v_n := public._t2_pto_qarz_hisob_v1(v_o.id);
      perform public._t2_kesh_yoz('pto_qarz', p_kompaniya_id, v_o.id, '', v_ver, v_n, (extract(epoch from clock_timestamp() - v_t1) * 1000)::integer);
    end if;
    v_n := public._t2_pto_qarz_belgi_v1(v_n, v_o.id);
    v_list := v_list || jsonb_build_array(jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom, 'holat', 'tayyor')
      || (v_n - array['obyekt_id', 'juftlar', 'belgilangan', 'fakt_akt_yoq', 'akt_fakt_yoq']));
    if p_obyekt_id is not null then
      v_natija := v_n || jsonb_build_object('obyekt_nom', v_o.nom);
    else
      v_juft := v_juft || coalesce((select jsonb_agg(e || jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom))
                  from (select e from jsonb_array_elements(v_n->'juftlar') e limit 15) t), '[]'::jsonb);
      v_fay := v_fay || coalesce((select jsonb_agg(e || jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom))
                  from (select e from jsonb_array_elements(v_n->'fakt_akt_yoq') e limit 15) t), '[]'::jsonb);
      v_afy := v_afy || coalesce((select jsonb_agg(e || jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom))
                  from (select e from jsonb_array_elements(v_n->'akt_fakt_yoq') e limit 15) t), '[]'::jsonb);
      v_bel := v_bel || coalesce((select jsonb_agg(e || jsonb_build_object('obyekt_id', v_o.id, 'obyekt_nom', v_o.nom))
                  from (select e from jsonb_array_elements(v_n->'belgilangan') e limit 15) t), '[]'::jsonb);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'versiya', 1, 'kompaniya_id', p_kompaniya_id, 'obyektlar', v_list,
    'hisoblanmoqda_soni', v_hisoblanmoqda, 'natija', v_natija, 'juftlar', v_juft, 'belgilangan', v_bel, 'fakt_akt_yoq', v_fay, 'akt_fakt_yoq', v_afy);
end $$;

-- ---------- 4) «to'g'ri, ikkalasi ham bajarilgan» belgisi ----------
create or replace function public.t2_juft_fakt_belgi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint,
  p_qator_a bigint, p_qator_b bigint, p_izoh text, p_belgi boolean default true, p_operation_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_a bigint := least(p_qator_a, p_qator_b); v_b bigint := greatest(p_qator_a, p_qator_b); v_ha numeric; v_hb numeric; v_n integer;
begin
  if p_actor_id is null or p_kompaniya_id is null or p_obyekt_id is null or p_qator_a is null or p_qator_b is null or p_qator_a = p_qator_b then
    return jsonb_build_object('ok', false, 'code', 'PARAMS');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_TOPILMADI');
  end if;
  if p_belgi is false then
    delete from public.t2_juft_fakt_belgi where obyekt_id = p_obyekt_id and qator_a = v_a and qator_b = v_b;
    get diagnostics v_n = row_count;
  else
    if p_izoh is null or btrim(p_izoh) = '' or length(p_izoh) > 500 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK'); end if;
    select round(fakt_hajm, 6) into v_ha from public.t2_qator_holat where qator_id = v_a and obyekt_id = p_obyekt_id and versiya_holat = 'faol';
    select round(fakt_hajm, 6) into v_hb from public.t2_qator_holat where qator_id = v_b and obyekt_id = p_obyekt_id and versiya_holat = 'faol';
    if v_ha is null or v_hb is null then return jsonb_build_object('ok', false, 'code', 'QATOR_TOPILMADI'); end if;
    if v_ha <> v_hb then return jsonb_build_object('ok', false, 'code', 'HAJM_OZGARGAN'); end if;
    insert into public.t2_juft_fakt_belgi as t (kompaniya_id, obyekt_id, qator_a, qator_b, hajm, izoh, actor_id, operation_id)
    values (p_kompaniya_id, p_obyekt_id, v_a, v_b, v_ha, btrim(p_izoh), p_actor_id, p_operation_id)
    on conflict (qator_a, qator_b) do update set hajm = excluded.hajm, izoh = excluded.izoh, actor_id = excluded.actor_id,
      operation_id = excluded.operation_id, yaratildi = now()
      where t.hajm is distinct from excluded.hajm or t.izoh is distinct from excluded.izoh;
    get diagnostics v_n = row_count;
  end if;
  if v_n > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'juft_fakt_belgi', 'smeta', p_obyekt_id,
      format('qator=%s,%s belgi=%s izoh=%s operation_id=%s', v_a, v_b, coalesce(p_belgi, true), left(coalesce(p_izoh, ''), 200), p_operation_id),
      'actor:' || p_actor_id::text, null);
  end if;
  return jsonb_build_object('ok', true, 'ozgardi', v_n > 0);
end $$;

-- ---------- 5) obyekt sinonimlari ----------
create or replace function public.t2_obyekt_sinonim_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_actor_id is null or p_kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  return jsonb_build_object('ok', true,
    'obyektlar', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.id)
                             from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat is distinct from 'bekor'), '[]'::jsonb),
    'sinonimlar', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'obyekt_id', s.obyekt_id, 'nom', s.nom) order by s.obyekt_id, s.id)
                             from public.t2_obyekt_sinonim s join public.t2_obyekt o on o.id = s.obyekt_id and o.holat is distinct from 'bekor'
                            where s.kompaniya_id = p_kompaniya_id and o.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

-- p_ochir_id berilsa — o'sha sinonim olib tashlanadi; aks holda p_nom qo'shiladi (takror — xato emas).
create or replace function public.t2_obyekt_sinonim_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint,
  p_nom text default null, p_ochir_id bigint default null, p_operation_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_nom text := btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g')); v_kalit text; v_n integer;
begin
  if p_actor_id is null or p_kompaniya_id is null or p_obyekt_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_TOPILMADI');
  end if;
  if p_ochir_id is not null then
    delete from public.t2_obyekt_sinonim where id = p_ochir_id and obyekt_id = p_obyekt_id and kompaniya_id = p_kompaniya_id
      returning nom into v_nom;
    get diagnostics v_n = row_count;
  else
    v_kalit := replace(lower(v_nom), 'ё', 'е');
    if length(v_nom) < 2 or length(v_nom) > 200 then return jsonb_build_object('ok', false, 'code', 'NOM_NOTOGRI'); end if;
    insert into public.t2_obyekt_sinonim (kompaniya_id, obyekt_id, nom, nom_kalit, actor_id, operation_id)
    values (p_kompaniya_id, p_obyekt_id, v_nom, v_kalit, p_actor_id, p_operation_id)
    on conflict (obyekt_id, nom_kalit) do nothing;
    get diagnostics v_n = row_count;
  end if;
  if v_n > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_sinonim', 'smeta', p_obyekt_id,
      format('%s: %s operation_id=%s', case when p_ochir_id is null then 'qoshildi' else 'olindi' end, v_nom, p_operation_id), 'actor:' || p_actor_id::text, null);
  end if;
  return jsonb_build_object('ok', true, 'ozgardi', v_n > 0);
end $$;

comment on function public.t2_kesh_pto_qarz_v1(bigint, bigint, bigint, integer) is 'PTO nazorati (hujjat qarzi, shubhali juft, akt<->fakt): kompaniya bir marta hisoblanadi (t2_hisob_kesh). a''zolik + smeta.read.';

revoke all on function public.t2_kesh_pto_qarz_v1(bigint, bigint, bigint, integer),
  public.t2_juft_fakt_belgi_v1(bigint, bigint, bigint, bigint, bigint, text, boolean, uuid),
  public.t2_obyekt_sinonim_royxat_v1(bigint, bigint),
  public.t2_obyekt_sinonim_yoz_v1(bigint, bigint, bigint, text, bigint, uuid) from public, anon, authenticated;
grant execute on function public.t2_kesh_pto_qarz_v1(bigint, bigint, bigint, integer),
  public.t2_juft_fakt_belgi_v1(bigint, bigint, bigint, bigint, bigint, text, boolean, uuid),
  public.t2_obyekt_sinonim_royxat_v1(bigint, bigint),
  public.t2_obyekt_sinonim_yoz_v1(bigint, bigint, bigint, text, bigint, uuid) to service_role;

commit;
