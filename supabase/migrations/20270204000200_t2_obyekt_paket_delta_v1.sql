-- Obyekt paketi DELTA sinxronizatsiyasi (ADR OBYEKT_PAKET_OFFLINE_DESKTOP_V1 §1.3, PR3; ROADMAP #9).
-- Qulfsiz FAQAT-QO'SHILADIGAN jurnal + xid8 snapshot-xmin gorizonti. Obyektga hisoblagich qatori YO'Q.
--   * Triggerlar statement darajasida (transition table), faqat INSERT qiladi: qator qulfi, navbat, deadlock yo'q.
--   * Bitta statement bitta obyektda >5000 qatorni o'zgartirsa — qator-qator emas, bitta 'toliq' yozuv (import yukini cheklaydi).
--   * Gorizont = pg_snapshot_xmin(pg_current_snapshot()): keyingi delta `txid >= gorizont` yozuvlarini oladi. Kech commit
--     qilingan tranzaksiya yo'qolmaydi (uning xid'i >= xmin), takror kelganlar idempotent (qator qiymati to'liq beriladi).
--   * Gorizont saqlash chegarasidan eski / kelajakdagi / kod muhri o'zgargan / 'toliq' yozuv bor / >5000 qator -> toliq_kerak.
-- Hech qanday biznes formulasi nusxalanmaydi: qator qiymatlari t2_qator + t2_qator_holat dan, aynan paket ustunlari.
-- Faqat fayl: production'ga qo'llash alohida review'dan keyin. t2_ozgarish arxivi (R2, #821) bu jurnalga tegmaydi.

create table if not exists public.t2_obyekt_jurnal (
  id           bigint generated always as identity primary key,
  kompaniya_id bigint,
  obyekt_id    bigint,
  qator_id     bigint,
  ota_id       bigint,
  tur          text   not null check (tur in ('q','h','meta','toliq')),
  txid         xid8   not null default pg_current_xact_id(),
  vaqt         timestamptz not null default now(),
  constraint t2_obyekt_jurnal_nuqta check (obyekt_id is not null or kompaniya_id is not null)
);
comment on table public.t2_obyekt_jurnal is
  'Obyekt paketi delta jurnali (faqat-qo''shiladi). tur: q=t2_qator, h=fakt/F2 qatori (t2_akt_qator), meta=meta manbasi, toliq=to''liq qayta yuklash. obyekt_id NULL = kompaniya darajasi.';
create index if not exists t2_obyekt_jurnal_obyekt_ix on public.t2_obyekt_jurnal (obyekt_id, txid) where obyekt_id is not null;
create index if not exists t2_obyekt_jurnal_komp_ix on public.t2_obyekt_jurnal (kompaniya_id, txid) where obyekt_id is null;
create index if not exists t2_obyekt_jurnal_txid_ix on public.t2_obyekt_jurnal (txid);
alter table public.t2_obyekt_jurnal enable row level security;
revoke all on table public.t2_obyekt_jurnal from public, anon, authenticated;

-- Saqlash chegarasi: shu txid va undan eski gorizontlar uchun jurnal TO'LIQ emas -> mijoz to'liq paket oladi.
create table if not exists public.t2_obyekt_jurnal_chegara (
  id    smallint primary key check (id = 1),
  pastki xid8 not null
);
alter table public.t2_obyekt_jurnal_chegara enable row level security;
revoke all on table public.t2_obyekt_jurnal_chegara from public, anon, authenticated;
-- Boshlang'ich chegara = shu migratsiya tranzaksiyasi: triggerlar o'rnatilishidan oldingi gorizont hech qachon delta olmaydi.
insert into public.t2_obyekt_jurnal_chegara (id, pastki) values (1, pg_current_xact_id()) on conflict (id) do nothing;

-- ---------- triggerlar (statement darajasi, transition table) ----------
-- t2_qator: har qator yozuvi (ota_id bilan: ko'chirilgan/o'chirilgan qatorning eski otasi ham yangilanadi).
create or replace function public.t2_obyekt_jurnal_qator_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'DELETE' then
    with s as (select obyekt_id, id, ota_id from old_t where obyekt_id is not null),
         c as (select obyekt_id, count(*) n from s group by obyekt_id)
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, ota_id, tur)
    select c.obyekt_id, null::bigint, null::bigint, 'toliq'::text from c where c.n > 5000
    union all select s.obyekt_id, s.id, s.ota_id, 'q'::text from s join c using (obyekt_id) where c.n <= 5000;
  elsif tg_op = 'INSERT' then
    with s as (select obyekt_id, id, ota_id from new_t where obyekt_id is not null),
         c as (select obyekt_id, count(*) n from s group by obyekt_id)
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, ota_id, tur)
    select c.obyekt_id, null::bigint, null::bigint, 'toliq'::text from c where c.n > 5000
    union all select s.obyekt_id, s.id, s.ota_id, 'q'::text from s join c using (obyekt_id) where c.n <= 5000;
  else
    with s as (select obyekt_id, id, ota_id from new_t where obyekt_id is not null
               union select obyekt_id, id, ota_id from old_t where obyekt_id is not null),
         c as (select obyekt_id, count(*) n from s group by obyekt_id)
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, ota_id, tur)
    select c.obyekt_id, null::bigint, null::bigint, 'toliq'::text from c where c.n > 5000
    union all select s.obyekt_id, s.id, s.ota_id, 'q'::text from s join c using (obyekt_id) where c.n <= 5000;
  end if;
  return null;
end $$;

-- t2_akt_qator: fakt/F2 qatori. obyekt t2_akt orqali; ota akt allaqachon o'chgan bo'lsa (cascade) t2_akt triggeri 'toliq' yozadi.
create or replace function public.t2_obyekt_jurnal_akt_qator_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'DELETE' then
    with s as (select a.obyekt_id, x.qator_id from old_t x join public.t2_akt a on a.id = x.akt_id where a.obyekt_id is not null),
         c as (select obyekt_id, count(*) n from s group by obyekt_id)
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, tur)
    select c.obyekt_id, null::bigint, 'toliq'::text from c where c.n > 5000
    union all select c.obyekt_id, null::bigint, 'meta'::text from c where c.n <= 5000
    union all select distinct s.obyekt_id, s.qator_id, 'h'::text from s join c using (obyekt_id) where c.n <= 5000 and s.qator_id is not null;
  elsif tg_op = 'INSERT' then
    with s as (select a.obyekt_id, x.qator_id from new_t x join public.t2_akt a on a.id = x.akt_id where a.obyekt_id is not null),
         c as (select obyekt_id, count(*) n from s group by obyekt_id)
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, tur)
    select c.obyekt_id, null::bigint, 'toliq'::text from c where c.n > 5000
    union all select c.obyekt_id, null::bigint, 'meta'::text from c where c.n <= 5000
    union all select distinct s.obyekt_id, s.qator_id, 'h'::text from s join c using (obyekt_id) where c.n <= 5000 and s.qator_id is not null;
  else
    with s as (select a.obyekt_id, x.qator_id from new_t x join public.t2_akt a on a.id = x.akt_id where a.obyekt_id is not null
               union select a.obyekt_id, x.qator_id from old_t x join public.t2_akt a on a.id = x.akt_id where a.obyekt_id is not null),
         c as (select obyekt_id, count(*) n from s group by obyekt_id)
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, tur)
    select c.obyekt_id, null::bigint, 'toliq'::text from c where c.n > 5000
    union all select c.obyekt_id, null::bigint, 'meta'::text from c where c.n <= 5000
    union all select distinct s.obyekt_id, s.qator_id, 'h'::text from s join c using (obyekt_id) where c.n <= 5000 and s.qator_id is not null;
  end if;
  return null;
end $$;
-- Eslatma: t2_akt_qator o'zgarishi F2 ro'yxati (muhr_xesh) ni ham o'zgartiradi -> har safar 'meta' (delta f2 ro'yxatini doim to'liq beradi).

-- t2_akt: holat/turi o'zgarsa akt qatorlarining F2/fakt hissasi o'zgaradi -> uning qatorlari 'h'. O'chirilsa (cascade qatorlarni yo'qotadi) -> 'toliq'.
create or replace function public.t2_obyekt_jurnal_akt_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, tur)
    select distinct obyekt_id, null::bigint, 'toliq'::text from old_t where obyekt_id is not null;
  else
    with a as (select id, obyekt_id from new_t where obyekt_id is not null),
         e as (select a.obyekt_id, aq.qator_id from a join public.t2_akt_qator aq on aq.akt_id = a.id where aq.qator_id is not null),
         c as (select obyekt_id, count(*) n from e group by obyekt_id)
    insert into public.t2_obyekt_jurnal (obyekt_id, qator_id, tur)
    select distinct a.obyekt_id, null::bigint, 'meta'::text from a
    union all select c.obyekt_id, null::bigint, 'toliq'::text from c where c.n > 5000
    union all select distinct e.obyekt_id, e.qator_id, 'h'::text from e join c using (obyekt_id) where c.n <= 5000;
  end if;
  return null;
end $$;

-- Meta manbalari (obyekt_id ustuni bor): podval, svod yaxlit, versiyalar, akt podval, shartnoma bog'.
create or replace function public.t2_obyekt_jurnal_meta_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.t2_obyekt_jurnal (obyekt_id, tur) select distinct obyekt_id, 'meta' from old_t where obyekt_id is not null;
  elsif tg_op = 'INSERT' then
    insert into public.t2_obyekt_jurnal (obyekt_id, tur) select distinct obyekt_id, 'meta' from new_t where obyekt_id is not null;
  else
    insert into public.t2_obyekt_jurnal (obyekt_id, tur)
    select distinct obyekt_id, 'meta' from (select obyekt_id from new_t union select obyekt_id from old_t) s where obyekt_id is not null;
  end if;
  return null;
end $$;

-- Nakrutka koeffitsientlari kompaniya darajasida: meta (obyekt_id NULL).
create or replace function public.t2_obyekt_jurnal_koef_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.t2_obyekt_jurnal (kompaniya_id, tur) select distinct kompaniya_id, 'meta' from old_t where kompaniya_id is not null;
  elsif tg_op = 'INSERT' then
    insert into public.t2_obyekt_jurnal (kompaniya_id, tur) select distinct kompaniya_id, 'meta' from new_t where kompaniya_id is not null;
  else
    insert into public.t2_obyekt_jurnal (kompaniya_id, tur)
    select distinct kompaniya_id, 'meta' from (select kompaniya_id from new_t union select kompaniya_id from old_t) s where kompaniya_id is not null;
  end if;
  return null;
end $$;

-- Snapshot qaytarish versiya triggerlarini chetlab o'tadi (muhr ham shuni qamraydi): har qaytarish = 'toliq'.
create or replace function public.t2_obyekt_jurnal_qaytarish_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  insert into public.t2_obyekt_jurnal (kompaniya_id, obyekt_id, tur)
  select distinct kompaniya_id, obyekt_id, 'toliq' from new_t where kompaniya_id is not null or obyekt_id is not null;
  return null;
end $$;

revoke all on function public.t2_obyekt_jurnal_qator_tr(), public.t2_obyekt_jurnal_akt_qator_tr(), public.t2_obyekt_jurnal_akt_tr(),
  public.t2_obyekt_jurnal_meta_tr(), public.t2_obyekt_jurnal_koef_tr(), public.t2_obyekt_jurnal_qaytarish_tr() from public, anon, authenticated;

do $$
declare r record; v_op text; v_ref text;
begin
  for r in select * from (values
      ('public.t2_qator', 't2_obyekt_jurnal_qator_tr', true),
      ('public.t2_akt_qator', 't2_obyekt_jurnal_akt_qator_tr', true),
      ('public.t2_akt', 't2_obyekt_jurnal_akt_tr', true),
      ('public.t2_akt_podval', 't2_obyekt_jurnal_meta_tr', true),
      ('public.t2_nakrutka_podval', 't2_obyekt_jurnal_meta_tr', true),
      ('public.t2_svod_yaxlit', 't2_obyekt_jurnal_meta_tr', true),
      ('public.t2_smeta_versiya', 't2_obyekt_jurnal_meta_tr', true),
      ('public.t2_shartnoma_bog', 't2_obyekt_jurnal_meta_tr', true),
      ('public.t2_nakrutka_koef', 't2_obyekt_jurnal_koef_tr', true),
      ('snapshot.qaytarish_jurnal', 't2_obyekt_jurnal_qaytarish_tr', false)) v(tbl, fn, majburiy)
  loop
    if to_regclass(r.tbl) is null then
      if r.majburiy then raise exception 'delta jurnal: jadval yo''q %', r.tbl; end if;
      raise notice 'delta jurnal: % yo''q — trigger qo''yilmadi', r.tbl;
      continue;
    end if;
    foreach v_op in array case when r.fn = 't2_obyekt_jurnal_qaytarish_tr' then array['INSERT'] else array['INSERT','UPDATE','DELETE'] end loop
      v_ref := case v_op when 'INSERT' then 'NEW TABLE AS new_t' when 'DELETE' then 'OLD TABLE AS old_t' else 'OLD TABLE AS old_t NEW TABLE AS new_t' end;
      execute format('drop trigger if exists %I on %s', 't2_obyekt_jurnal_' || lower(v_op), r.tbl);
      execute format('create trigger %I after %s on %s referencing %s for each statement execute function public.%I()',
                     't2_obyekt_jurnal_' || lower(v_op), v_op, r.tbl, v_ref, r.fn);
    end loop;
  end loop;
end $$;

-- ---------- saqlash: kunlik chaqiriladi (cron boshqa joyda sozlanadi) ----------
create or replace function public.t2_obyekt_jurnal_tozala_v1(p_kun integer default 30, p_limit integer default 50000)
returns bigint language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_n bigint; v_max xid8;
begin
  if p_kun is null or p_kun < 7 then raise exception 'saqlash kamida 7 kun' using errcode = '22023'; end if;
  with d as (
    delete from public.t2_obyekt_jurnal where id in (
      select id from public.t2_obyekt_jurnal where vaqt < now() - make_interval(days => p_kun) order by id limit greatest(p_limit, 1))
    returning txid)
  select count(*), (select txid from d order by txid desc limit 1) into v_n, v_max from d;
  -- Chegara faqat oldinga siljiydi: o'chirilgan eng katta txid va undan eski gorizontlar endi to'liq paket oladi.
  if v_max is not null then
    update public.t2_obyekt_jurnal_chegara set pastki = v_max where id = 1 and pastki < v_max;
  end if;
  return v_n;
end $$;
revoke all on function public.t2_obyekt_jurnal_tozala_v1(integer, integer) from public, anon, authenticated;
grant execute on function public.t2_obyekt_jurnal_tozala_v1(integer, integer) to service_role;

-- ---------- kod muhri: paket formulasi/ko'rinishi o'zgarsa eski gorizontlar yaroqsiz ----------
create or replace function public.t2_obyekt_paket_kod_v1() returns text
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select md5(coalesce((select string_agg(md5(pg_get_functiondef(p.oid)), ',' order by p.oid) from pg_proc p where p.oid in (
        'public.t2_obyekt_paket_v1(bigint,bigint)'::regprocedure,
        'public.t2_obyekt_nakrutka_v1(bigint,bigint,bigint)'::regprocedure,
        'public.t2_almashtirilgan_hajm(bigint)'::regprocedure,
        'public.t2_almashtirilgan_oz_hajm(bigint)'::regprocedure,
        'public._t2_f2_narxda_v1(numeric,numeric,numeric)'::regprocedure)), '')
    || pg_get_viewdef('public.t2_qator_holat'::regclass) || pg_get_viewdef('public.t2_zamena_qoplash'::regclass)
    || 't2-delta/1');
$$;
revoke all on function public.t2_obyekt_paket_kod_v1() from public, anon, authenticated;
grant execute on function public.t2_obyekt_paket_kod_v1() to service_role;

-- ---------- to'liq paket + gorizont (bitta snapshot) ----------
create or replace function public.t2_obyekt_paket_toliq_v1(p_obyekt_id bigint, p_actor_id bigint)
returns json language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare v_muhr text; v_body json;
begin
  -- STABLE: muhr, gorizont va tana bitta snapshotda (gorizont xmin shu snapshotdan).
  v_muhr := public.t2_obyekt_paket_muhr_v1(p_obyekt_id, p_actor_id);
  v_body := public.t2_obyekt_paket_v1(p_obyekt_id, p_actor_id);
  perform set_config('response.headers', jsonb_build_array(
    jsonb_build_object('ETag', v_muhr),
    jsonb_build_object('X-Paket-Xmin', pg_snapshot_xmin(pg_current_snapshot())::text),
    jsonb_build_object('X-Paket-Kod', public.t2_obyekt_paket_kod_v1()))::text, true);
  return v_body;
end $$;
revoke all on function public.t2_obyekt_paket_toliq_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_obyekt_paket_toliq_v1(bigint, bigint) to service_role;

-- ---------- DELTA ----------
create or replace function public.t2_obyekt_paket_delta_v1(p_obyekt_id bigint, p_actor_id bigint, p_dan_xmin text, p_kod text)
returns json language plpgsql stable security definer
set search_path to 'public', 'pg_temp'
set work_mem to '16MB'
as $$
declare
  v_komp bigint; v_xmin xid8; v_kod text; v_h xid8; v_pastki xid8; v_sabab text;
  v_ids bigint[]; v_all bigint[]; v_meta boolean;
  v_rows json; v_del json; v_bol json; v_f2 json; v_metajs json; v_nk jsonb;
  v_soni bigint; v_jami numeric; v_tur_xato bigint; v_muhr text;
  c_chegara constant int := 5000;
begin
  if p_obyekt_id is null or p_obyekt_id <= 0 then raise exception 'obyekt_id majburiy' using errcode = '22023'; end if;
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then raise exception 'obyekt topilmadi' using errcode = 'P0002'; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);

  v_xmin := pg_snapshot_xmin(pg_current_snapshot());
  v_kod := public.t2_obyekt_paket_kod_v1();
  select pastki into v_pastki from public.t2_obyekt_jurnal_chegara where id = 1;

  if p_dan_xmin is null or p_dan_xmin !~ '^[0-9]{1,19}$' then v_sabab := 'gorizont_yoq';
  else
    begin v_h := p_dan_xmin::xid8; exception when others then v_sabab := 'gorizont_yoq'; end;
  end if;
  if v_sabab is null then
    if v_pastki is null then v_sabab := 'chegara_yoq';
    elsif v_h > v_xmin then v_sabab := 'gorizont_kelajak';
    elsif v_h <= v_pastki then v_sabab := 'gorizont_eski';
    elsif p_kod is distinct from v_kod then v_sabab := 'kod_ozgargan';
    elsif exists (select 1 from public.t2_obyekt_jurnal j
                   where j.tur = 'toliq' and j.txid >= v_h
                     and (j.obyekt_id = p_obyekt_id or (j.obyekt_id is null and j.kompaniya_id = v_komp))) then v_sabab := 'toliq_yozuv';
    end if;
  end if;
  if v_sabab is null then
    -- Chegaralangan o'qish: c_chegara+1 dan ortiq aniq qator -> to'liq.
    select coalesce(array_agg(j.qator_id), '{}') into v_ids
      from (select distinct qator_id from public.t2_obyekt_jurnal
             where obyekt_id = p_obyekt_id and txid >= v_h and tur in ('q','h') and qator_id is not null limit c_chegara + 2) j;
    if cardinality(v_ids) > c_chegara then v_sabab := 'ozgarish_kop'; end if;
  end if;

  if v_sabab is not null then
    perform set_config('response.headers', jsonb_build_array(
      jsonb_build_object('X-Paket-Xmin', v_xmin::text), jsonb_build_object('X-Paket-Kod', v_kod))::text, true);
    return json_build_object('format', 't2-delta/1', 'toliq_kerak', true, 'sabab', v_sabab, 'obyekt_id', p_obyekt_id,
                             'xmin', v_xmin::text, 'kod', v_kod);
  end if;

  select exists (select 1 from public.t2_obyekt_jurnal j
                  where j.tur = 'meta' and j.txid >= v_h
                    and (j.obyekt_id = p_obyekt_id or (j.obyekt_id is null and j.kompaniya_id = v_komp))) into v_meta;

  -- Kengaytirish: o'zgargan qatorlar + eski/yangi otalar + almashtirish bog'lari, so'ng barcha ajdodlar (hosila jami'lar ajdodlarda).
  with recursive seed(id) as (
    select unnest(v_ids) union select j.ota_id from public.t2_obyekt_jurnal j
     where j.obyekt_id = p_obyekt_id and j.txid >= v_h and j.tur = 'q' and j.ota_id is not null),
  link(id) as (
    select id from seed
    union select c.id from public.t2_qator c where c.obyekt_id = p_obyekt_id and c.replaces_line_id in (select id from seed)
    union select c.replaces_line_id from public.t2_qator c where c.obyekt_id = p_obyekt_id and c.id in (select id from seed) and c.replaces_line_id is not null),
  up(id) as (
    select id from link
    union select q.ota_id from up join public.t2_qator q on q.id = up.id and q.obyekt_id = p_obyekt_id where q.ota_id is not null)
  select coalesce(array_agg(id), '{}') into v_all from (select id from up limit 2 * c_chegara + 2) z;
  if cardinality(v_all) > 2 * c_chegara then
    perform set_config('response.headers', jsonb_build_array(
      jsonb_build_object('X-Paket-Xmin', v_xmin::text), jsonb_build_object('X-Paket-Kod', v_kod))::text, true);
    return json_build_object('format', 't2-delta/1', 'toliq_kerak', true, 'sabab', 'ozgarish_kop', 'obyekt_id', p_obyekt_id,
                             'xmin', v_xmin::text, 'kod', v_kod);
  end if;

  with r as (
    select q.id, q.ota_id, q.daraja, q.tartib, q.tur, q.kat, q.kod, q.nom, q.birlik, q.hajm, q.narx, q.summa, q.norma,
           q.narx_usul, q.versiya, q.qoshimcha, q.zamena, q.xom_qator, q.raqam,
           h.fakt_hajm, h.fakt_summa, h.f2_hajm, h.f2_summa, h.f2_summa_nomalum, h.f2_summa_yoq, h.direct_fakt_hajm, h.fakt_manbasi,
           h.almashtirilgan_hajm, h.almashtirilgan_summa, h.f2_narx, h.smeta_hajm
      from public.t2_qator q
      join public.t2_qator_holat h on h.id = q.id and h.obyekt_id = p_obyekt_id
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.id = any (v_all))
  select (select count(*) from r where tur is null or tur not in ('rz','bl','rs','mat','ob')),
         coalesce(json_agg(json_build_object(
           'id', id, 'ota_id', ota_id, 'daraja', daraja, 'tartib', tartib, 'tur', tur, 'kat', kat, 'kod', kod, 'nom', nom, 'birlik', birlik,
           'hajm', hajm, 'narx', narx, 'summa', summa, 'norma', norma, 'narx_usul', narx_usul, 'versiya', versiya,
           'qoshimcha', qoshimcha::int, 'zamena', zamena::int, 'xom_qator', xom_qator, 'raqam', raqam,
           'fakt_hajm', fakt_hajm, 'fakt_summa', fakt_summa, 'f2_hajm', f2_hajm, 'f2_summa', f2_summa,
           'f2_summa_nomalum', f2_summa_nomalum, 'f2_summa_yoq', f2_summa_yoq, 'direct_fakt_hajm', direct_fakt_hajm,
           'fakt_manbasi', (fakt_manbasi = 'BL_NORMA')::int, 'almashtirilgan_hajm', almashtirilgan_hajm,
           'almashtirilgan_summa', almashtirilgan_summa, 'f2_narx', f2_narx, 'smeta_hajm', smeta_hajm) order by tartib, id), '[]'::json)
    into v_tur_xato, v_rows from r;
  if v_tur_xato > 0 then
    raise exception 'obyekt delta: % qatorda noma''lum tur (rz/bl/rs/mat/ob kutilgan)', v_tur_xato using errcode = 'XX000';
  end if;

  -- Hozir faol bo'lmagan so'ralgan id'lar = o'chirilgan (yoki faol versiyadan chiqqan).
  select coalesce(json_agg(d.id order by d.id), '[]'::json) into v_del
    from (select id from unnest(v_all) id
           except select q.id from public.t2_qator q where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.id = any (v_all)) d;

  -- Ota -> tartiblangan bolalar ro'yxati (ota 0 = ildiz). Mijoz daraxt tartibini faqat shundan tiklaydi.
  select coalesce(json_object_agg(g.p, g.ch), '{}'::json) into v_bol from (
    select coalesce(q.ota_id, 0) p, array_agg(q.id order by q.tartib, q.id) ch
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
       and (q.ota_id = any (select unnest(v_all) union select j.ota_id from public.t2_obyekt_jurnal j
                             where j.obyekt_id = p_obyekt_id and j.txid >= v_h and j.tur = 'q' and j.ota_id is not null)
            or (q.ota_id is null and exists (select 1 from public.t2_qator z where z.obyekt_id = p_obyekt_id and z.id = any (v_all) and z.ota_id is null)))
     group by coalesce(q.ota_id, 0)) g;

  -- Yaxlitlik: hozirgi faol qatorlar soni va id yig'indisi (mijoz ulashdan keyin tekshiradi; mos kelmasa to'liq).
  select count(*), coalesce(sum(id), 0) into v_soni, v_jami
    from public.t2_qator where obyekt_id = p_obyekt_id and versiya_holat = 'faol';

  -- F2 ro'yxati doim to'liq (kichik), paket bilan bir xil manba.
  select coalesce(json_agg(json_build_object(
           'akt_id', a.id, 'raqam', a.raqam, 'oy', a.oy, 'holat', a.holat, 'lifecycle_status', a.lifecycle_status,
           'versiya', a.versiya, 'hujjat_jami', a.hujjat_jami, 'muhr_xesh', m.x) order by a.oy, a.id), '[]'::json)
    into v_f2
    from public.t2_akt a
    left join lateral (select md5(string_agg(aq.id::text || ':' || aq.versiya::text, ',' order by aq.id)) x
                         from public.t2_akt_qator aq where aq.akt_id = a.id) m on true
   where a.obyekt_id = p_obyekt_id and a.tur = 'f2';

  if v_meta then
    -- Paket meta'si bilan BIR XIL ta'rif (t2_obyekt_paket_v1, 20261211200000). pglite testi delta.meta == paket.meta ni tekshiradi.
    v_nk := public.t2_obyekt_nakrutka_v1(p_obyekt_id, p_actor_id, null);
    v_metajs := json_build_object(
      'podval', (select json_build_object('id', p.id, 'nom', p.nom, 'versiya', p.versiya, 'qatorlar', p.qatorlar)
                   from public.t2_nakrutka_podval p
                  where p.obyekt_id = p_obyekt_id and p.kompaniya_id = v_komp and p.faol order by p.id desc limit 1),
      'akt_podval', (select coalesce(json_agg(json_build_object('akt_id', p.akt_id, 'blok', p.blok, 'manba', p.manba, 'manba_akt_id', p.manba_akt_id,
          'ishora', p.ishora, 'nk', p.nk, 'qatorlar', p.qatorlar,
          'itogo1', p.itogo1, 'itogo2', p.itogo2, 'itogo3', p.itogo3, 'itogo4', p.itogo4,
          'nds_foiz', p.nds_foiz, 'hujjat_pryamye', p.hujjat_pryamye, 'hujjat_itogo4', p.hujjat_itogo4,
          'hujjat_nds', p.hujjat_nds, 'hujjat_vsego', p.hujjat_vsego,
          'masshtab', p.masshtab, 'tekshiruv', p.tekshiruv, 'versiya', p.versiya) order by p.akt_id, p.blok), '[]'::json)
        from public.t2_akt_podval p where p.obyekt_id = p_obyekt_id and p.kompaniya_id = v_komp),
      'koeffitsientlar', v_nk->'koeffitsientlar',
      'nk_manba', v_nk->>'nk_manba',
      'shartnoma_id', v_nk->'shartnoma_id',
      'nakrutka_podval_id', v_nk->'nakrutka_podval_id',
      'cats', v_nk->'cats',
      'cats_kaskad', v_nk->'cats_kaskad',
      'svod_yaxlit', (select coalesce(json_agg(json_build_object('id', y.id, 'qator_id', y.qator_id, 'svod_summa', y.svod_summa,
                                        'qqs_stavka', y.qqs_stavka, 'turi', y.turi, 'versiya', y.versiya) order by y.id), '[]'::json)
                        from public.t2_svod_yaxlit y where y.obyekt_id = p_obyekt_id and y.faol),
      'svod_yaxlit_jami', v_nk->'svod_yaxlit',
      'versiyalar', (select coalesce(json_agg(json_build_object('id', v.id, 'nom', v.nom, 'tur', v.tur, 'holat', v.holat,
                                        'manba_sana', v.manba_sana, 'yaratildi', v.yaratildi) order by v.id), '[]'::json)
                       from public.t2_smeta_versiya v where v.obyekt_id = p_obyekt_id));
  end if;

  v_muhr := public.t2_obyekt_paket_muhr_v1(p_obyekt_id, p_actor_id);
  perform set_config('response.headers', jsonb_build_array(
    jsonb_build_object('ETag', v_muhr),
    jsonb_build_object('X-Paket-Xmin', v_xmin::text),
    jsonb_build_object('X-Paket-Kod', v_kod))::text, true);

  return json_build_object(
    'format', 't2-delta/1', 'toliq_kerak', false, 'obyekt_id', p_obyekt_id, 'xmin', v_xmin::text, 'kod', v_kod,
    'soni', v_soni, 'id_jami', v_jami, 'qatorlar', v_rows, 'ochirilgan', v_del, 'bolalar', v_bol, 'f2', v_f2,
    'meta_bor', v_meta, 'meta', v_metajs);
end $$;
comment on function public.t2_obyekt_paket_delta_v1(bigint, bigint, text, text) is
  'Obyekt paketi delta (ADR §1.3): gorizont (xid8 xmin) dan beri o''zgargan faol qatorlar (+ajdodlar), o''chirilganlar, ota->bolalar tartibi, F2 ro''yxati, kerak bo''lsa meta. toliq_kerak=true bo''lsa mijoz to''liq paketni oladi.';
revoke all on function public.t2_obyekt_paket_delta_v1(bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.t2_obyekt_paket_delta_v1(bigint, bigint, text, text) to service_role;

comment on function public.t2_obyekt_jurnal_qaytarish_tr() is
  'Snapshot qaytarish jurnali triggeri: har qaytarish uchun obyektga bitta ''toliq'' jurnal yozuvi (qator qiymatini o''qimaydi). versiya: texnik (jurnalga faqat yozadi; smeta qator versiyasi hisobiga kirmaydi).';

-- Saqlash siyosati reyestri (TS: functions/_shared/arxiv-siyosat.ts bilan mos bo'lishi shart)
insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_obyekt_jurnal', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'delta jurnali: t2_obyekt_jurnal_tozala_v1 o''zi tozalaydi (saqlash chegarasi); sovuq arxivga o''tkazilmaydi')
on conflict (jadval) do nothing;
