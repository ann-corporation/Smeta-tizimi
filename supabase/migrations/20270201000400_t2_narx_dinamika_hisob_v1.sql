-- NARX-DINAMIKA-F4 (docs/architecture/NARX_DINAMIKASI.md §4, §7, §8 F4): hisob dvigateli + kesh t2_obyekt_narx_kesh.
-- Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori; DB 491/500 MB — F0 saqlash rejasi avval). Yangi cron YO'Q (egasi qarori):
-- yangilash funksiyalari tayyor, jadvalga qo'yish — keyingi qaror. Faqat ADDITIV: yangi 2 jadval + funksiyalar + triggerlar.
-- Mavjud smeta/F2/protokol/ombor jadvallariga YOZILMAYDI; hisob yadrosi (_t2_summa_paket_hisob_v1, ustama) QAYTA YOZILMAYDI.
-- Bog'liqlik: F1 (t2_narx_joriy_v1 — MUZLATILGAN imzo), t2_qator_holat_v2 (F2 hajm), _t2_obyekt_nk_v1 + _t2_summa_paket_hisob_v1 (ustama yadrosi).
-- F3 tutashuvi: _t2_narx_indeks_koef_v1 (F3 to'ldiradi). NULL = noma'lum => indeks bahosi yo'q => narx NOMA'LUM (0 ham, smeta narxi ham emas).
--
-- HISOBLAR (obyekt bo'yicha; narx QQS SIZ; asosiy raqam USTAMASIZ):
--   (a) smeta@baza vs smeta@X : malum.baza / malum.joriy / malum.farq  (joriy narxi MA'LUM qatorlar), nomalum.baza (NOMA'LUM qism, baza narxda ALOHIDA)
--   (b) qolgan ish = smeta_hajm - F2 hajm (plyus qator: GREATEST(.,0); MINUS qator: LEAST(.,0); F2>smeta = ortiqcha, H3 ga KIRMAYDI),
--       joriy narxda qayta baholangan => kutilayotgan o'sish qoldiq.malum.farq = sum(qoldiq_hajm * (joriy - baza_narx))
--   (c) resurs bo'yicha narx farqi (baza_narx = |hajm| bo'yicha vaznli, joriy, farq, farq_foiz, manba/daraja/ishonch/sana/eskirgan_kun)
--   (d) qamrov: qoldiq qiymati (BAZA narxda, |.|) ichida joriy narxi ma'lum ulush; noma'lum ulush ALOHIDA (qamrov.nomalum_baza)
--   Ustamali farq: ustama yadrosi orqali (kategoriya agregati => _t2_summa_paket_hisob_v1), HAR DOIM taxminiy:true (ustama bazasi
--   egasi tomonidan tasdiqlanmagan, doc §2 4-qator). Yadro tashqarisida 1.12 / round(pul,2) YOZILMAGAN.
--   Joriy narx: t2_narx_joriy_v1 (qator_id BERILMAYDI => protokol qatlami (c-farq) bu yerga aralashmaydi: «bozor - smeta» alohida);
--   hudud=NULL (Q6 qarori yo'q), p_xarid_kun=NULL (chegara qarori yo'q), baza_sana — ixtiyoriy parametr (NULL => indeks bahosi yo'q).
--   Yaxlit (t2_svod_yaxlit) ichidagi barg qatorlar narxlanmaydi (yaxlit_qator_soni). Faqat faol versiya (AGENTS §2c): versiya_holat='faol'.
--
-- KESH (t2_obyekt_kesh naqshi, o'z iflos jadvali bilan: mavjud t2_obyekt_kesh_iflos o'chiriladi — ikkinchi iste'molchi uni ishlatolmaydi):
--   t2_obyekt_narx_kesh (obyekt_id, hisob_sana) -> paket jsonb. t2_obyekt_narx_iflos — monoton versiya hisoblagich (o'chirilmaydi):
--   kesh qatori iflos_versiya = hisob boshidagi versiya; o'qish: versiya < hozirgi => 'eskirgan' (poyga himoyasi, sana bo'yicha aniq).
--   Statement-darajali triggerlar: t2_qator, t2_akt, t2_akt_qator, t2_svod_yaxlit, t2_nakrutka_podval, t2_nakrutka_koef, t2_shartnoma_bog,
--   t2_narx_kuzatuv (kuzatuv yozilsa/bekor bo'lsa — shu kompaniyaning KESHI BOR obyektlari; kalit indeksi saqlanmaydi: saqlash tejaladi).
--   Yangilash: t2_obyekt_narx_kesh_yangila_v1 (partiya: 'iflos' | 'kesh' | 'barchasi'; cron KEYINROQ), t2_narx_dinamika_yangila_v1 (qo'lda RPC).
--   O'qish: t2_narx_dinamika_v1 FAQAT keshdan (jonli hisob YO'Q; kesh yo'q => kesh='yoq').
--
-- SAQLASH BAHOSI (bayt; paket jsonb TOAST/pglz): jami+kat+qamrov ~3 KB; resurslar <= 2x75 (eng katta |farq| va eng katta qoldiq ∪) ~ 0,25 KB/ta
--   => <= ~38 KB xom, ~12-15 KB siqilgan; nomalum_resurslar <= 75 ~ 12 KB xom. Obyekt boshiga <= ~50 KB xom (~17 KB siqilgan), har obyekt <= 2 sana
--   (eng so'nggi hisoblangan 2 tasi saqlanadi, eskilari yangilashda o'chadi). 39 obyekt x 2 sana x ~17 KB ~ 1,3 MB (tipik 0,4-0,6 MB, resurslar
--   kam obyektlarda ancha kam). Jadval qatori ~ obyekt_id/sana/kompaniya/versiya ~ 60 B + pk ~ 40 B. iflos jadval: <= 39 qator (~ 6 KB).
--   Aggregatsiya faqat obyekt x resurs darajasida (t2_qator ga nusxa YO'Q). QO'LLASH PAYTIDA (backfill YO'Q): bo'sh jadvallar + funksiyalar < 0,3 MB.
--   Doc §7 (kesh ~1,6 MB) bahosiga SIG'ADI; F0 saqlash qarori (9 MB zaxira) F1 uchun ham shart bo'lib qoladi.
-- Migratsiyada o'z begin/commit YO'Q (siblinglar kabi; ijrochi tranzaksiyada qo'llaydi).

-- ── 1. Jadvallar ──
create table if not exists public.t2_obyekt_narx_kesh (
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  hisob_sana date not null,
  kompaniya_id bigint not null,
  paket jsonb not null,
  iflos_versiya bigint not null default 0,
  hisoblandi timestamptz not null default now(),
  hisob_ms integer,
  primary key (obyekt_id, hisob_sana)
);
create index if not exists t2_obyekt_narx_kesh_komp_idx on public.t2_obyekt_narx_kesh (kompaniya_id);

create table if not exists public.t2_obyekt_narx_iflos (
  obyekt_id bigint primary key,
  kompaniya_id bigint not null,
  versiya bigint not null default 1,
  sabab text,
  vaqt timestamptz not null default clock_timestamp()
);

alter table public.t2_obyekt_narx_kesh enable row level security;
alter table public.t2_obyekt_narx_iflos enable row level security;
revoke all on public.t2_obyekt_narx_kesh, public.t2_obyekt_narx_iflos from public, anon, authenticated;
-- Yozish FAQAT nomli funksiyalar (security definer) orqali; gateway faqat o'qiydi (F1 kabi).
grant select on public.t2_obyekt_narx_kesh, public.t2_obyekt_narx_iflos to service_role;

-- ── 2. Iflos belgilash (tartiblangan upsert — o'zaro deadlock yo'q) ──
create or replace function public._t2_narx_kesh_belgila_v1(p_ids bigint[], p_sabab text)
returns void language sql volatile security definer set search_path = public, pg_temp as $$
  insert into public.t2_obyekt_narx_iflos (obyekt_id, kompaniya_id, sabab)
  select o.id, o.kompaniya_id, p_sabab
    from public.t2_obyekt o
   where o.id = any(coalesce(p_ids, '{}'::bigint[]))
   order by o.id
  on conflict (obyekt_id) do update
    set versiya = public.t2_obyekt_narx_iflos.versiya + 1, vaqt = clock_timestamp(), sabab = excluded.sabab;
$$;

-- Statement-darajali triggerlar (jadval x insert/update/delete). {T}: yangi/eski o'tish jadvali.
do $gen$
declare
  j record; op text; v_nom text; v_ifoda text; v_ref text;
begin
  for j in
    select * from (values
      ('t2_qator',            'select t.obyekt_id from {T} t', false),
      ('t2_akt',              'select t.obyekt_id from {T} t', false),
      ('t2_akt_qator',        'select coalesce(t.obyekt_id, a.obyekt_id) from {T} t left join public.t2_akt a on a.id = t.akt_id', false),
      ('t2_svod_yaxlit',      'select t.obyekt_id from {T} t', true),
      ('t2_nakrutka_podval',  'select t.obyekt_id from {T} t where t.obyekt_id is not null union select o.id from {T} t join public.t2_obyekt o on o.kompaniya_id = t.kompaniya_id where t.obyekt_id is null', true),
      ('t2_nakrutka_koef',    'select o.id from {T} t join public.t2_obyekt o on o.kompaniya_id = t.kompaniya_id where t.shartnoma_id is null union select b.obyekt_id from {T} t join public.t2_shartnoma_bog b on b.shartnoma_id = t.shartnoma_id', true),
      ('t2_shartnoma_bog',    'select t.obyekt_id from {T} t', true)
    ) as x(tbl, ifoda, ikkala)
  loop
    foreach op in array array['ins', 'upd', 'del'] loop
      v_nom := 't2_narx_kesh_' || j.tbl || '_' || op;
      if op = 'ins' then
        v_ifoda := replace(j.ifoda, '{T}', 'yangi');
        v_ref := 'referencing new table as yangi';
      elsif op = 'del' then
        v_ifoda := replace(j.ifoda, '{T}', 'eski');
        v_ref := 'referencing old table as eski';
      elsif j.ikkala then
        v_ifoda := replace(j.ifoda, '{T}', 'yangi') || ' union ' || replace(j.ifoda, '{T}', 'eski');
        v_ref := 'referencing new table as yangi old table as eski';
      else
        v_ifoda := replace(j.ifoda, '{T}', 'yangi');
        v_ref := 'referencing new table as yangi';
      end if;
      execute format($f$
        create or replace function public._%1$s() returns trigger language plpgsql security definer
        set search_path = public, pg_temp as $b$
        begin
          perform public._t2_narx_kesh_belgila_v1(array(select s.x from (%2$s) s(x) where s.x is not null), %3$L);
          return null;
        end $b$;$f$, v_nom, v_ifoda, j.tbl);
      execute format('revoke all on function public._%1$s() from public, anon, authenticated', v_nom);
      execute format('drop trigger if exists %1$s on public.%2$I', v_nom, j.tbl);
      execute format('create trigger %1$s after %2$s on public.%3$I %4$s for each statement execute function public._%1$s()',
        v_nom, case op when 'ins' then 'insert' when 'upd' then 'update' else 'delete' end, j.tbl, v_ref);
    end loop;
  end loop;
end $gen$;

-- Narx kuzatuvi (F1, append-only): yangi kuzatuv yoki bekor => shu kompaniyaning keshi bor obyektlari iflos.
create or replace function public._t2_narx_kesh_kuzatuv_ins() returns trigger language plpgsql security definer
set search_path = public, pg_temp as $b$
begin
  perform public._t2_narx_kesh_belgila_v1(array(
    select k.obyekt_id from public.t2_obyekt_narx_kesh k where k.kompaniya_id in (select y.kompaniya_id from yangi y)), 't2_narx_kuzatuv');
  return null;
end $b$;
create or replace function public._t2_narx_kesh_kuzatuv_upd() returns trigger language plpgsql security definer
set search_path = public, pg_temp as $b$
begin
  perform public._t2_narx_kesh_belgila_v1(array(
    select k.obyekt_id from public.t2_obyekt_narx_kesh k where k.kompaniya_id in (select y.kompaniya_id from yangi y)), 't2_narx_kuzatuv');
  return null;
end $b$;
drop trigger if exists t2_narx_kesh_t2_narx_kuzatuv_ins on public.t2_narx_kuzatuv;
drop trigger if exists t2_narx_kesh_t2_narx_kuzatuv_upd on public.t2_narx_kuzatuv;
create trigger t2_narx_kesh_t2_narx_kuzatuv_ins after insert on public.t2_narx_kuzatuv
  referencing new table as yangi for each statement execute function public._t2_narx_kesh_kuzatuv_ins();
create trigger t2_narx_kesh_t2_narx_kuzatuv_upd after update on public.t2_narx_kuzatuv
  referencing new table as yangi for each statement execute function public._t2_narx_kesh_kuzatuv_upd();

-- ── 3. Hisob yordamchisi: kategoriya qatorlari (jsonb massiv) -> yadro agregati (kalitlar _t2_summa_agg_v1 bilan bir xil) ──
create or replace function public._t2_narx_agg_kat_v1(p_kat jsonb, p_f1 text, p_f2 text default null)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  with s as (
    select e->>'kat' as kat,
           coalesce((e->>p_f1)::numeric, 0) + case when p_f2 is null then 0 else coalesce((e->>p_f2)::numeric, 0) end as v
      from jsonb_array_elements(coalesce(p_kat, '[]'::jsonb)) e)
  select jsonb_build_object(
    'chel', coalesce(sum(v) filter (where kat = 'ЧЕЛ'), 0),
    'mash', coalesce(sum(v) filter (where kat = 'МАШ'), 0),
    'mat',  coalesce(sum(v) filter (where kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД')), 0),
    'ob',   coalesce(sum(v) filter (where kat = 'ОБ'), 0),
    'mk',   coalesce(sum(v) filter (where kat = 'М/К'), 0),
    'kab',  coalesce(sum(v) filter (where kat = 'КАБ'), 0),
    'bez',  coalesce(sum(v) filter (where kat = 'БЕЗСКЛАД'), 0),
    'nomalum', coalesce(sum(v) filter (where kat is null or kat not in ('ЧЕЛ', 'МАШ', 'МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ')), 0))
  from s
$$;

-- ── 4. HISOB (faqat o'qiydi; yozmaydi). Natija — paket jsonb (kesh shu paketni saqlaydi). ──
create or replace function public._t2_narx_dinamika_hisobla_v1(
  p_obyekt_id bigint, p_sana date default null, p_baza_sana date default null, p_top integer default 75)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $function$
declare
  v_komp bigint;
  v_sana date := coalesce(p_sana, (now() at time zone 'Asia/Tashkent')::date);
  v_top integer := least(greatest(coalesce(p_top, 75), 1), 300);
  v_nk jsonb; v_kat jsonb; v_res jsonb; v_nomres jsonb; v_cnt jsonb;
  v_sb_m numeric; v_sj_m numeric; v_sb_n numeric; v_qb_m numeric; v_qj_m numeric; v_qb_n numeric;
  v_um jsonb := null; v_um_q jsonb := null; v_um_xato text := null;
  v_abs_m numeric; v_abs_n numeric; v_abs_t numeric;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND'); end if;

  with recursive holat as materialized (
    select h.qator_id, h.ota_id, h.kod, h.nom, h.birlik, h.kat, h.smeta_hajm, h.smeta_narx, h.smeta_summa, coalesce(h.f2_hajm, 0) as f2
      from public._t2_qator_holat_v2(array[p_obyekt_id]) h
     where h.versiya_holat = 'faol'                      -- AGENTS §2c (A): smeta asosi faqat faol versiya
  ),
  ota as (select distinct ota_id as id from holat where ota_id is not null),
  yr as (
    select y.qator_id as id from public.t2_svod_yaxlit y where y.faol and y.obyekt_id = p_obyekt_id
    union
    select h.qator_id from holat h join yr on h.ota_id = yr.id
  ),
  leaf as (   -- faqat BARG qatorlar (yig'indi qatorlar ikki marta sanalmaydi)
    select h.*, (yr.id is not null) as yaxlit
      from holat h left join ota on ota.id = h.qator_id left join yr on yr.id = h.qator_id
     where ota.id is null
  ),
  rws as materialized (
    select l.kod, l.nom, l.birlik, l.kat, l.smeta_hajm, l.smeta_narx, l.smeta_summa, l.f2,
           nullif(public.t2_resurs_nom_kalit(l.kod), '') as kod_key,
           public.t2_resurs_nom_kalit(l.nom) as nom_key,
           coalesce(public.t2_resurs_birlik_kalit(l.birlik), '') as birlik_key,
           case when l.smeta_hajm < 0 then least(l.smeta_hajm - l.f2, 0) else greatest(l.smeta_hajm - l.f2, 0) end as q,
           case when l.smeta_hajm >= 0 then greatest(l.f2 - l.smeta_hajm, 0) else 0 end as ort
      from leaf l
     where not l.yaxlit and l.smeta_narx is not null and l.smeta_summa is not null and l.smeta_hajm is not null
       and (l.smeta_hajm <> 0 or l.f2 <> 0)
  ),
  rk as (
    select r.*, case when r.kod_key is not null then 'k:' || r.kod_key when r.nom_key <> '' then 'n:' || r.nom_key else '?' end as gk
      from rws r
  ),
  gr0 as (
    select rk.gk, rk.birlik_key, rk.kat, min(rk.kod) as kod, min(rk.nom) as nom, min(rk.birlik) as birlik,
           count(*) as n, sum(rk.smeta_hajm) as sum_h, sum(abs(rk.smeta_hajm)) as abs_h, sum(rk.smeta_hajm * rk.smeta_narx) as sum_hn,
           sum(abs(rk.smeta_hajm) * rk.smeta_narx) as abs_hn, sum(rk.smeta_summa) as sum_s, sum(rk.q) as sum_q,
           sum(rk.q * rk.smeta_narx) as sum_qn, sum(rk.ort * rk.smeta_narx) as ort_n, count(*) filter (where rk.ort > 0) as ort_soni,
           min(rk.smeta_narx) as min_narx, max(rk.smeta_narx) as max_narx
      from rk group by rk.gk, rk.birlik_key, rk.kat
  ),
  gr1 as (select g.*, coalesce(g.abs_hn / nullif(g.abs_h, 0), g.min_narx) as baza_narx from gr0 g),
  gr as materialized (
    select g.*, pr.j, case when pr.j->>'ok' = 'true' then (pr.j->>'narx')::numeric end as joriy
      from gr1 g
      left join lateral (select public.t2_narx_joriy_v1(v_komp, g.kod, g.nom, g.birlik, null::text, v_sana, null::bigint, g.kat,
                                                       g.baza_narx, p_baza_sana, null::integer) as j where g.gk <> '?') pr on true
  ),
  gd as materialized (
    select g.*, (g.joriy is not null) as malum,
           case when g.joriy is not null then g.joriy * g.sum_h - g.sum_hn end as d_s,
           case when g.joriy is not null then g.joriy * g.sum_q - g.sum_qn end as d_q,
           g.sum_s as sb, case when g.joriy is not null then g.sum_s + (g.joriy * g.sum_h - g.sum_hn) end as sj,
           g.sum_qn as qb, case when g.joriy is not null then g.joriy * g.sum_q end as qj,
           (g.j->>'taxminiy') = 'true' as tax
      from gr g
  ),
  kat_s as (
    select d.kat,
           coalesce(sum(d.sb) filter (where d.malum), 0) as sb_m, coalesce(sum(d.sj) filter (where d.malum), 0) as sj_m,
           coalesce(sum(d.sb) filter (where not d.malum), 0) as sb_n,
           coalesce(sum(d.qb) filter (where d.malum), 0) as qb_m, coalesce(sum(d.qj) filter (where d.malum), 0) as qj_m,
           coalesce(sum(d.qb) filter (where not d.malum), 0) as qb_n
      from gd d group by d.kat
  ),
  sel as (
    (select d.gk, d.birlik_key, d.kat from gd d where d.malum and (d.sum_q <> 0 or d.sum_h <> 0)
      order by abs(d.d_q) desc, abs(d.qj) desc, d.gk limit v_top)
    union
    (select d.gk, d.birlik_key, d.kat from gd d where d.malum and d.sum_q <> 0 order by abs(d.qj) desc, d.gk limit v_top)
  ),
  selnom as (
    select d.* from gd d where not d.malum and d.sum_q <> 0 order by abs(d.qb) desc, d.gk limit v_top
  )
  select
    (select coalesce(jsonb_agg(jsonb_build_object('kat', k.kat, 'smeta_baza_malum', k.sb_m, 'smeta_joriy_malum', k.sj_m,
        'smeta_baza_nomalum', k.sb_n, 'qoldiq_baza_malum', k.qb_m, 'qoldiq_joriy_malum', k.qj_m, 'qoldiq_baza_nomalum', k.qb_n)
        order by k.kat), '[]'::jsonb) from kat_s k),
    (select coalesce(jsonb_agg(jsonb_build_object(
        'kalit', s.gk, 'kod', s.kod, 'nom', s.nom, 'birlik', s.birlik, 'kat', s.kat, 'qator_soni', s.n,
        'hajm', s.sum_h, 'qoldiq_hajm', s.sum_q, 'baza_narx', s.baza_narx, 'baza_narx_har_xil', s.min_narx <> s.max_narx,
        'joriy_narx', s.joriy, 'farq', s.joriy - s.baza_narx,
        'farq_foiz', case when s.baza_narx > 0 then (s.joriy - s.baza_narx) / s.baza_narx * 100 end,
        'smeta_baza', s.sb, 'smeta_joriy', s.sj, 'smeta_farq', s.d_s,
        'qoldiq_baza', s.qb, 'qoldiq_joriy', s.qj, 'qoldiq_farq', s.d_q,
        'manba', s.j->>'manba', 'daraja', (s.j->>'daraja')::integer, 'ishonch', s.j->>'ishonch', 'taxminiy', coalesce(s.tax, false),
        'narx_sana', s.j->>'sana', 'eskirgan_kun', (s.j->>'eskirgan_kun')::integer)
        order by abs(s.d_q) desc, abs(s.qj) desc, s.gk), '[]'::jsonb)
       from gd s join sel on sel.gk = s.gk and sel.birlik_key = s.birlik_key and sel.kat is not distinct from s.kat),
    (select coalesce(jsonb_agg(jsonb_build_object(
        'kalit', n.gk, 'kod', n.kod, 'nom', n.nom, 'birlik', n.birlik, 'kat', n.kat, 'qator_soni', n.n,
        'hajm', n.sum_h, 'qoldiq_hajm', n.sum_q, 'baza_narx', n.baza_narx, 'smeta_baza', n.sb, 'qoldiq_baza', n.qb)
        order by abs(n.qb) desc, n.gk), '[]'::jsonb) from selnom n),
    (select jsonb_build_object(
        'resurs_soni', count(*), 'qator_soni', coalesce(sum(d.n), 0),
        'q_malum_soni', count(*) filter (where d.malum and d.sum_q <> 0),
        'q_nomalum_soni', count(*) filter (where not d.malum and d.sum_q <> 0),
        'q_taxminiy_soni', count(*) filter (where d.malum and d.sum_q <> 0 and coalesce(d.tax, false)),
        'abs_m', coalesce(sum(abs(d.qb)) filter (where d.malum and d.sum_q <> 0), 0),
        'abs_n', coalesce(sum(abs(d.qb)) filter (where not d.malum and d.sum_q <> 0), 0),
        'abs_t', coalesce(sum(abs(d.qb)) filter (where d.malum and d.sum_q <> 0 and coalesce(d.tax, false)), 0),
        'ortiqcha_summa', coalesce(sum(d.ort_n), 0), 'ortiqcha_soni', coalesce(sum(d.ort_soni), 0),
        'kalitsiz_qator_soni', coalesce(sum(d.n) filter (where d.gk = '?'), 0),
        'jami_malum_soni', (select count(*) from gd x where x.malum and (x.sum_q <> 0 or x.sum_h <> 0)),
        'jami_nomalum_soni', (select count(*) from gd x where not x.malum and x.sum_q <> 0),
        'bazasiz_qator_soni', (select count(*) from leaf l where not l.yaxlit and (l.smeta_narx is null or l.smeta_summa is null or l.smeta_hajm is null)),
        'yaxlit_qator_soni', (select count(*) from leaf l where l.yaxlit))
       from gd d)
  into v_kat, v_res, v_nomres, v_cnt;

  select coalesce(sum((e->>'smeta_baza_malum')::numeric), 0), coalesce(sum((e->>'smeta_joriy_malum')::numeric), 0),
         coalesce(sum((e->>'smeta_baza_nomalum')::numeric), 0), coalesce(sum((e->>'qoldiq_baza_malum')::numeric), 0),
         coalesce(sum((e->>'qoldiq_joriy_malum')::numeric), 0), coalesce(sum((e->>'qoldiq_baza_nomalum')::numeric), 0)
    into v_sb_m, v_sj_m, v_sb_n, v_qb_m, v_qj_m, v_qb_n
    from jsonb_array_elements(v_kat) e;
  v_abs_m := (v_cnt->>'abs_m')::numeric; v_abs_n := (v_cnt->>'abs_n')::numeric; v_abs_t := (v_cnt->>'abs_t')::numeric;

  -- Ustamali: ustama yadrosi (kategoriya agregati => paket). HAR DOIM taxminiy (ustama bazasi egasi tomonidan tasdiqlanmagan).
  begin
    v_nk := (public._t2_obyekt_nk_v1(p_obyekt_id))->'nk';
    if v_nk is not null then
      v_um := jsonb_build_object(
        'taxminiy', true,
        'baza', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'smeta_baza_malum', 'smeta_baza_nomalum'), v_nk))->'ustamali',
        'malum_baza', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'smeta_baza_malum'), v_nk))->'ustamali',
        'malum_joriy', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'smeta_joriy_malum'), v_nk))->'ustamali',
        'nomalum_baza', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'smeta_baza_nomalum'), v_nk))->'ustamali');
      v_um_q := jsonb_build_object(
        'taxminiy', true,
        'baza', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'qoldiq_baza_malum', 'qoldiq_baza_nomalum'), v_nk))->'ustamali',
        'malum_baza', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'qoldiq_baza_malum'), v_nk))->'ustamali',
        'malum_joriy', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'qoldiq_joriy_malum'), v_nk))->'ustamali',
        'nomalum_baza', (public._t2_summa_paket_hisob_v1(public._t2_narx_agg_kat_v1(v_kat, 'qoldiq_baza_nomalum'), v_nk))->'ustamali');
      v_um := v_um || jsonb_build_object('malum_farq', (v_um->>'malum_joriy')::numeric - (v_um->>'malum_baza')::numeric);
      v_um_q := v_um_q || jsonb_build_object('malum_farq', (v_um_q->>'malum_joriy')::numeric - (v_um_q->>'malum_baza')::numeric);
    end if;
  exception when others then
    v_um := null; v_um_q := null; v_um_xato := sqlstate;   -- kesh hisobi ustama xatosidan buzilmasin; ustamali noma'lum (NULL)
  end;

  return jsonb_build_object(
    'ok', true, 'versiya', 1, 'obyekt_id', p_obyekt_id, 'hisob_sana', v_sana, 'baza_sana', p_baza_sana,
    'pul', jsonb_build_object('qqs', 'qqs_siz', 'asosiy', 'ustamasiz', 'ustamali_taxminiy', true),
    'smeta', jsonb_build_object(
      'baza', v_sb_m + v_sb_n,
      'malum', jsonb_build_object('baza', v_sb_m, 'joriy', v_sj_m, 'farq', v_sj_m - v_sb_m),
      'nomalum', jsonb_build_object('baza', v_sb_n),
      'ustamali', v_um),
    'qoldiq', jsonb_build_object(
      'baza', v_qb_m + v_qb_n,
      'malum', jsonb_build_object('baza', v_qb_m, 'joriy', v_qj_m, 'farq', v_qj_m - v_qb_m),
      'nomalum', jsonb_build_object('baza', v_qb_n),
      'ortiqcha', jsonb_build_object('baza_summa', (v_cnt->>'ortiqcha_summa')::numeric, 'soni', (v_cnt->>'ortiqcha_soni')::integer),
      'ustamali', v_um_q),
    'qamrov', jsonb_build_object(
      'olchov', 'qoldiq_baza_abs',
      'jami', v_abs_m + v_abs_n, 'malum', v_abs_m, 'nomalum', v_abs_n, 'taxminiy', v_abs_t,
      'malum_foiz', case when v_abs_m + v_abs_n > 0 then v_abs_m / (v_abs_m + v_abs_n) * 100 end,
      'nomalum_foiz', case when v_abs_m + v_abs_n > 0 then v_abs_n / (v_abs_m + v_abs_n) * 100 end,
      'resurs_soni', (v_cnt->>'resurs_soni')::integer, 'qator_soni', (v_cnt->>'qator_soni')::integer,
      'qoldiqli_malum_resurs_soni', (v_cnt->>'q_malum_soni')::integer,
      'qoldiqli_nomalum_resurs_soni', (v_cnt->>'q_nomalum_soni')::integer,
      'qoldiqli_taxminiy_resurs_soni', (v_cnt->>'q_taxminiy_soni')::integer,
      'bazasiz_qator_soni', (v_cnt->>'bazasiz_qator_soni')::integer,
      'kalitsiz_qator_soni', (v_cnt->>'kalitsiz_qator_soni')::integer,
      'yaxlit_qator_soni', (v_cnt->>'yaxlit_qator_soni')::integer),
    'kat', v_kat,
    'resurslar', v_res,
    'nomalum_resurslar', v_nomres,
    'kesilgan', jsonb_build_object('malum_jami', (v_cnt->>'jami_malum_soni')::integer, 'malum_royxatda', jsonb_array_length(v_res),
                                   'nomalum_jami', (v_cnt->>'jami_nomalum_soni')::integer, 'nomalum_royxatda', jsonb_array_length(v_nomres),
                                   'limit', v_top))
    || case when v_um_xato is not null then jsonb_build_object('ustamali_xato', v_um_xato) else '{}'::jsonb end;
end $function$;

-- ── 5. Keshga yozish (bitta obyekt, bitta sana). Poyga himoyasi: iflos versiyasi hisob BOSHIDA o'qiladi. ──
create or replace function public._t2_narx_kesh_yoz_v1(
  p_obyekt_id bigint, p_sana date default null, p_baza_sana date default null, p_top integer default 75)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp
as $function$
declare
  v_komp bigint; v_iv bigint; v_t0 timestamptz := clock_timestamp(); v_p jsonb; v_ms integer;
  v_sana date := coalesce(p_sana, (now() at time zone 'Asia/Tashkent')::date);
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then
    delete from public.t2_obyekt_narx_kesh where obyekt_id = p_obyekt_id;
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND');
  end if;
  select coalesce(max(i.versiya), 0) into v_iv from public.t2_obyekt_narx_iflos i where i.obyekt_id = p_obyekt_id;
  v_p := public._t2_narx_dinamika_hisobla_v1(p_obyekt_id, v_sana, p_baza_sana, p_top);
  if coalesce(v_p->>'ok', 'false') <> 'true' then return v_p; end if;
  v_ms := (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer;
  insert into public.t2_obyekt_narx_kesh as k (obyekt_id, hisob_sana, kompaniya_id, paket, iflos_versiya, hisoblandi, hisob_ms)
  values (p_obyekt_id, v_sana, v_komp, v_p, v_iv, now(), v_ms)
  on conflict (obyekt_id, hisob_sana) do update
    set kompaniya_id = excluded.kompaniya_id, paket = excluded.paket, iflos_versiya = excluded.iflos_versiya,
        hisoblandi = excluded.hisoblandi, hisob_ms = excluded.hisob_ms;
  -- saqlash tejami: obyekt boshiga eng so'nggi hisoblangan 2 sana
  delete from public.t2_obyekt_narx_kesh k
   where k.obyekt_id = p_obyekt_id
     and k.hisob_sana not in (select x.hisob_sana from public.t2_obyekt_narx_kesh x where x.obyekt_id = p_obyekt_id
                               order by x.hisoblandi desc, x.hisob_sana desc limit 2);
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'hisob_sana', v_sana, 'hisob_ms', v_ms, 'iflos_versiya', v_iv);
end $function$;

-- ── 6. Partiyaviy yangilash (kelajakdagi cron uchun; HOZIR cron YO'Q). rejim: 'iflos' | 'kesh' | 'barchasi' ──
create or replace function public.t2_obyekt_narx_kesh_yangila_v1(
  p_byudjet_s integer default 40, p_rejim text default 'iflos', p_sana date default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp
as $function$
declare
  r record; v_t0 timestamptz := clock_timestamp(); v_soni integer := 0; v_qoldi integer := 0; v_xato integer := 0; v_x jsonb;
  v_sana date := coalesce(p_sana, (now() at time zone 'Asia/Tashkent')::date);
begin
  if p_rejim is null or p_rejim not in ('iflos', 'kesh', 'barchasi') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  if not pg_try_advisory_xact_lock(hashtext('t2_obyekt_narx_kesh_yangila_v1')) then
    return jsonb_build_object('ok', true, 'o_tkazildi', 'band');
  end if;
  for r in
    select o.id as obyekt_id
      from public.t2_obyekt o
      left join public.t2_obyekt_narx_iflos i on i.obyekt_id = o.id
      left join public.t2_obyekt_narx_kesh k on k.obyekt_id = o.id and k.hisob_sana = v_sana
     where case p_rejim
             when 'barchasi' then true
             when 'kesh' then exists (select 1 from public.t2_obyekt_narx_kesh x where x.obyekt_id = o.id)
             else i.obyekt_id is not null and (k.obyekt_id is null or k.iflos_versiya < i.versiya)
           end
     order by i.vaqt nulls last, o.id
  loop
    if extract(epoch from clock_timestamp() - v_t0) >= greatest(coalesce(p_byudjet_s, 40), 0) then v_qoldi := v_qoldi + 1; continue; end if;
    begin
      v_x := public._t2_narx_kesh_yoz_v1(r.obyekt_id, v_sana);
      if coalesce(v_x->>'ok', 'false') = 'true' then v_soni := v_soni + 1; else v_xato := v_xato + 1; end if;
    exception when others then
      v_xato := v_xato + 1;   -- bitta obyekt xatosi butun partiyani to'xtatmasin
    end;
  end loop;
  return jsonb_build_object('ok', true, 'hisoblandi', v_soni, 'qoldi', v_qoldi, 'xato', v_xato, 'hisob_sana', v_sana);
end $function$;

-- ── 7. Qo'lda yangilash RPC (idempotent: natija deterministik; qayta chaqirish aynan shu paketni beradi) ──
create or replace function public.t2_narx_dinamika_yangila_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_sana date default null,
  p_majbur boolean default false, p_baza_sana date default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp
as $function$
declare
  v_sana date := coalesce(p_sana, (now() at time zone 'Asia/Tashkent')::date);
  v_k record; v_iv bigint; v_x jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND');   -- tenant chegarasi
  end if;
  if v_sana < date '2000-01-01' or v_sana > (now() at time zone 'Asia/Tashkent')::date + 400 then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI');
  end if;
  select k.hisoblandi, k.iflos_versiya into v_k from public.t2_obyekt_narx_kesh k where k.obyekt_id = p_obyekt_id and k.hisob_sana = v_sana;
  select coalesce(max(i.versiya), 0) into v_iv from public.t2_obyekt_narx_iflos i where i.obyekt_id = p_obyekt_id;
  -- DB og'ir yuklangan: toza va yangi (60 s) kesh qayta hisoblanmaydi (majburlamasa)
  if found and not coalesce(p_majbur, false) and v_k.iflos_versiya >= v_iv and v_k.hisoblandi > now() - interval '60 seconds'
     and p_baza_sana is null then
    return jsonb_build_object('ok', true, 'yangilandi', false, 'sabab', 'yangi', 'hisob_sana', v_sana, 'hisoblandi', v_k.hisoblandi);
  end if;
  if not pg_try_advisory_xact_lock(hashtext('t2_narx_dinamika_yangila_v1:' || p_obyekt_id::text)) then
    return jsonb_build_object('ok', true, 'yangilandi', false, 'sabab', 'band', 'hisob_sana', v_sana);
  end if;
  v_x := public._t2_narx_kesh_yoz_v1(p_obyekt_id, v_sana, p_baza_sana);
  if coalesce(v_x->>'ok', 'false') <> 'true' then return v_x; end if;
  return jsonb_build_object('ok', true, 'yangilandi', true, 'hisob_sana', v_sana, 'hisob_ms', (v_x->>'hisob_ms')::integer);
end $function$;

-- ── 8. O'qish (MUZLATILGAN o'qish API: F5 UI, F6 Jarvis) — FAQAT keshdan; jonli hisob YO'Q ──
-- Qaytish: {ok, obyekt_id, hisob_sana, kesh:'toza'|'eskirgan'|'yoq', hisoblandi, hisob_ms, paket}
--   kesh='eskirgan' => oxirgi hisoblangan paket + iflos belgisi (UI «yangilash» tugmasi: t2_narx_dinamika_yangila_v1);
--   kesh='yoq'      => paket=null, mavjud_sanalar (shu obyektning boshqa keshlangan sanalari).
-- p_kat: resurslar/nomalum_resurslar ro'yxatini kategoriya bo'yicha filtrlaydi (jami raqamlar FILTRLANMAYDI); p_resurs_limit 1..300.
create or replace function public.t2_narx_dinamika_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_sana date default null,
  p_kat text default null, p_resurs_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $function$
declare
  v_sana date := coalesce(p_sana, (now() at time zone 'Asia/Tashkent')::date);
  v_lim integer := least(greatest(coalesce(p_resurs_limit, 50), 1), 300);
  v_kat text := nullif(btrim(p_kat), '');
  v_k record; v_iv bigint; v_res jsonb; v_nom jsonb; v_sanalar jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND');   -- tenant chegarasi
  end if;
  select coalesce(max(i.versiya), 0) into v_iv from public.t2_obyekt_narx_iflos i where i.obyekt_id = p_obyekt_id;
  select k.paket, k.iflos_versiya, k.hisoblandi, k.hisob_ms into v_k
    from public.t2_obyekt_narx_kesh k where k.obyekt_id = p_obyekt_id and k.hisob_sana = v_sana and k.kompaniya_id = p_kompaniya_id;
  if not found then
    select coalesce(jsonb_agg(x.hisob_sana order by x.hisob_sana desc), '[]'::jsonb) into v_sanalar
      from public.t2_obyekt_narx_kesh x where x.obyekt_id = p_obyekt_id and x.kompaniya_id = p_kompaniya_id;
    return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'hisob_sana', v_sana, 'kesh', 'yoq', 'paket', null, 'mavjud_sanalar', v_sanalar);
  end if;
  select coalesce(jsonb_agg(z.e order by z.ord), '[]'::jsonb) into v_res from (
    select e, ord from jsonb_array_elements(coalesce(v_k.paket->'resurslar', '[]'::jsonb)) with ordinality t(e, ord)
     where v_kat is null or e->>'kat' = v_kat order by ord limit v_lim) z;
  select coalesce(jsonb_agg(z.e order by z.ord), '[]'::jsonb) into v_nom from (
    select e, ord from jsonb_array_elements(coalesce(v_k.paket->'nomalum_resurslar', '[]'::jsonb)) with ordinality t(e, ord)
     where v_kat is null or e->>'kat' = v_kat order by ord limit v_lim) z;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'hisob_sana', v_sana,
    'kesh', case when v_k.iflos_versiya >= v_iv then 'toza' else 'eskirgan' end,
    'hisoblandi', v_k.hisoblandi, 'hisob_ms', v_k.hisob_ms,
    'paket', (v_k.paket - 'resurslar' - 'nomalum_resurslar') || jsonb_build_object('resurslar', v_res, 'nomalum_resurslar', v_nom));
end $function$;

-- ── 9. Huquqlar ──
revoke all on function public._t2_narx_kesh_belgila_v1(bigint[], text) from public, anon, authenticated;
revoke all on function public._t2_narx_kesh_kuzatuv_ins() from public, anon, authenticated;
revoke all on function public._t2_narx_kesh_kuzatuv_upd() from public, anon, authenticated;
revoke all on function public._t2_narx_agg_kat_v1(jsonb, text, text) from public, anon, authenticated;
revoke all on function public._t2_narx_dinamika_hisobla_v1(bigint, date, date, integer) from public, anon, authenticated;
revoke all on function public._t2_narx_kesh_yoz_v1(bigint, date, date, integer) from public, anon, authenticated;
revoke all on function public.t2_obyekt_narx_kesh_yangila_v1(integer, text, date) from public, anon, authenticated;
revoke all on function public.t2_narx_dinamika_yangila_v1(bigint, bigint, bigint, date, boolean, date) from public, anon, authenticated;
revoke all on function public.t2_narx_dinamika_v1(bigint, bigint, bigint, date, text, integer) from public, anon, authenticated;
grant execute on function public.t2_obyekt_narx_kesh_yangila_v1(integer, text, date) to service_role;
grant execute on function public.t2_narx_dinamika_yangila_v1(bigint, bigint, bigint, date, boolean, date) to service_role;
grant execute on function public.t2_narx_dinamika_v1(bigint, bigint, bigint, date, text, integer) to service_role;

comment on function public._t2_narx_kesh_belgila_v1(bigint[], text) is 'versiya: texnik. Narx keshi iflos belgisi; t2_qator o''qimaydi.';
comment on function public._t2_narx_agg_kat_v1(jsonb, text, text) is 'versiya: texnik. Kategoriya qatorlari -> yadro agregati (sof hisob).';
comment on function public._t2_narx_dinamika_hisobla_v1(bigint, date, date, integer) is
  'Narx dinamikasi hisobi (faqat o''qiydi): smeta@baza vs @X, qolgan ish qayta baholash, resurs narx farqi, qamrov. Faqat faol versiya (_t2_qator_holat_v2 + versiya_holat=faol). versiya: texnik';
comment on function public._t2_narx_kesh_yoz_v1(bigint, date, date, integer) is 'versiya: texnik. Bitta obyekt/sana keshini yozadi (o''z jadvaliga).';
comment on function public.t2_obyekt_narx_kesh_yangila_v1(integer, text, date) is 'versiya: texnik. Partiyaviy kesh yangilash (cron keyinroq).';
comment on function public.t2_narx_dinamika_yangila_v1(bigint, bigint, bigint, date, boolean, date) is 'versiya: texnik. Qo''lda kesh yangilash RPC (tenant + a''zolik).';
comment on function public.t2_narx_dinamika_v1(bigint, bigint, bigint, date, text, integer) is
  'Narx dinamikasi o''qish API (F5 UI / F6 Jarvis): faqat keshdan; kesh = toza|eskirgan|yoq. versiya: texnik';
