-- 20270202000500 - R2 ARXIV v1: mavjud sovuq-arxiv platformasini (20261224300000) XAVFSIZROQ va kengroq qiladi. QO'LLANMAYDI (egasi tasdiqlaydi).
-- Yangi platforma EMAS: t2_arxiv_siyosat / t2_arxiv_bolak (manifest, r2_key + sha256 + ochirildi/tiklandi) / t2_arxiv_batch_v1 / yoz / ochir / tikla qoladi.
-- Bu migratsiya:
--  1) _t2_arxiv_shart_v1(jadval): jadvalga xos QO'SHIMCHA sovuq-shart (ro'yxatdan tashqari jadvalga '' qaytaradi). Batch VA o'chirish ikkalasi shuni
--     ishlatadi (o'chirishda qayta tekshiriladi) => tanlangan qator keyin jonli bo'lib qolsa o'chirilmaydi.
--       t2_ozgarish : jadval='t2_qator' qatorlari FAQAT muhr oynasidan OLDIN bo'lsa (t2_qator_muhr_farq: z.vaqt >= asos_vaqt oynasi jurnal_soni/oxirgi_kim ni beradi);
--                     muhrsiz qator tarixi yoki oynadagi yozuv arxivlanmaydi. Boshqa jadval nomlari - faqat muddat.
--       t2_signal   : faqat state in (resolved, dismissed) va yopilganiga >= 14 kun; ochiq signal HECH QACHON. (Boss paneli/xarita/AI ishchi faqat
--                     state='open' yoki so'nggi 24 soat/14 kunni o'qiydi; t2_signal_emit bir xil operation_id da yangi qator yaratib qayta ochadi.)
--  2) t2_arxiv_batch_v1 / t2_arxiv_ochir_v1 qayta yoziladi: faqat `%8$s`/`%7$s` shart qo'shildi (qolgani aynan asl nusxa; rollback faylida asl matn).
--  3) t2_arxiv_reja_v1(): DRY-RUN - har qator-arxiv jadvali uchun ko'chadigan qator soni va siqilmagan JSON baytlari (faqat o'qish, 30 s).
--  4) t2_arxiv_manifest_v1(): tiklash/o'qish uchun manifest ro'yxati (R2 kaliti, sha256, qator oralig'i).
--  5) t2_arxiv_snap_nomzod_v2(kun, songgi_n, limit): snapshot bloklari - har obyektning SO'NGGI N snapshoti va p_kun kundan yangilari issiq qoladi.
--  6) siyosat: t2_signal saqlanadi -> qator-arxiv (30 kun). t2_ozgarish 30 kun o'zgarmadi (qo'shimcha shart bilan).
-- Hamma funksiya: security definer, search_path qat'iy, statement_timeout/lock_timeout, FAQAT service_role. Cron YO'Q.
-- ESLATMA: DELETE diskni qaytarmaydi - hajm faqat VACUUM FULL dan keyin kamayadi (docs/ops/R2_ARXIV_REJA.md §7).
begin;
set local lock_timeout = '3s';

-- ───────── 1. Jadvalga xos qo'shimcha shart (alias doim q) ─────────
create or replace function public._t2_arxiv_shart_v1(p_jadval text)
returns text language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case p_jadval
    when 't2_ozgarish' then
      ' and (q.jadval is distinct from ''t2_qator'' or (q.qator_id is not null'
      || ' and exists (select 1 from public.t2_qator_muhr m where m.qator_id = q.qator_id and m.yopildi is null)'
      || ' and q.vaqt < (select min(m2.asos_vaqt) from public.t2_qator_muhr m2 where m2.qator_id = q.qator_id and m2.yopildi is null)))'
    when 't2_signal' then
      ' and q.state in (''resolved'', ''dismissed'') and coalesce(q.resolved_at, q.updated_at) < now() - interval ''14 days'''
    else ''
  end
$$;

-- ───────── 2. Batch (faqat o'qish) va o'chirish: qo'shimcha shart bilan ─────────
create or replace function public.t2_arxiv_batch_v1(p_jadval text, p_limit integer default 1000, p_after text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare s public.t2_arxiv_siyosat; v_sql text; v_res jsonb; v_lim integer := least(greatest(coalesce(p_limit, 1000), 1), 2000);
begin
  select * into s from public.t2_arxiv_siyosat where jadval = p_jadval and rejim = 'qator-arxiv';
  if not found then raise exception 't2_arxiv_batch_v1: % arxiv jadvali emas', p_jadval using errcode = '22023'; end if;
  v_sql := format(
    'select coalesce(jsonb_agg(jsonb_build_object(''k'', x.k::text, ''t'', x.t, ''r'', x.r) order by x.k), ''[]''::jsonb) '
    'from (select q.%1$I as k, q.%2$I as t, to_jsonb(q) as r from public.%3$I q '
    'where q.%2$I < now() - make_interval(days => %4$s)%5$s%6$s%8$s order by q.%1$I limit %7$s) x',
    s.kalit, s.vaqt, s.jadval, s.saqlash_kun,
    case when s.shart_ustun is not null then format(' and q.%I is distinct from %L', s.shart_ustun, s.shart_emas) else '' end,
    case when p_after is not null then format(' and q.%I > %L::%s', s.kalit, p_after, s.kalit_tur) else '' end,
    v_lim, public._t2_arxiv_shart_v1(s.jadval));
  execute v_sql into v_res;
  return v_res;
end $$;

create or replace function public.t2_arxiv_ochir_v1(p_jadval text, p_r2_key text, p_idlar text[])
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare s public.t2_arxiv_siyosat; m public.t2_arxiv_bolak; v_n bigint;
begin
  select * into s from public.t2_arxiv_siyosat where jadval = p_jadval and rejim = 'qator-arxiv';
  if not found then return jsonb_build_object('ok', false, 'code', 'JADVAL_NOMALUM'); end if;
  select * into m from public.t2_arxiv_bolak where jadval = p_jadval and r2_key = p_r2_key;
  if not found then return jsonb_build_object('ok', false, 'code', 'MANIFEST_YOQ'); end if;
  if p_idlar is null or cardinality(p_idlar) = 0 or cardinality(p_idlar) > 2000 or cardinality(p_idlar) <> m.qator_soni then
    return jsonb_build_object('ok', false, 'code', 'SON_MOS_EMAS');
  end if;
  -- Muddat, siyosat sharti VA jadvalga xos shart QAYTA tekshiriladi: o'zgargan/yangilangan/jonli bo'lib qolgan qator o'chirilmaydi.
  execute format('delete from public.%1$I q where q.%2$I = any($1::%3$s[]) and q.%4$I < now() - make_interval(days => %5$s)%6$s%7$s',
    s.jadval, s.kalit, s.kalit_tur, s.vaqt, s.saqlash_kun,
    case when s.shart_ustun is not null then format(' and q.%I is distinct from %L', s.shart_ustun, s.shart_emas) else '' end,
    public._t2_arxiv_shart_v1(s.jadval))
    using p_idlar;
  get diagnostics v_n = row_count;
  update public.t2_arxiv_bolak set ochirildi = now() where id = m.id;
  return jsonb_build_object('ok', true, 'ochirildi', v_n);
end $$;

-- ───────── 3. DRY-RUN reja (faqat o'qish) ─────────
create or replace function public.t2_arxiv_reja_v1()
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare s public.t2_arxiv_siyosat; v_sql text; v_n bigint; v_b bigint; v_out jsonb := '[]'::jsonb;
begin
  for s in select * from public.t2_arxiv_siyosat where rejim = 'qator-arxiv' order by jadval loop
    v_sql := format(
      'select count(*), coalesce(sum(octet_length(to_jsonb(q)::text)), 0) from public.%1$I q where q.%2$I < now() - make_interval(days => %3$s)%4$s%5$s',
      s.jadval, s.vaqt, s.saqlash_kun,
      case when s.shart_ustun is not null then format(' and q.%I is distinct from %L', s.shart_ustun, s.shart_emas) else '' end,
      public._t2_arxiv_shart_v1(s.jadval));
    execute v_sql into v_n, v_b;
    v_out := v_out || jsonb_build_array(jsonb_build_object('jadval', s.jadval, 'saqlash_kun', s.saqlash_kun, 'qator', v_n, 'json_bayt', v_b));
  end loop;
  return v_out;
end $$;

-- ───────── 4. Manifest ro'yxati (tiklash/o'qish uchun) ─────────
create or replace function public.t2_arxiv_manifest_v1(p_jadval text, p_limit integer default 200, p_before bigint default null)
returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '10s' as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]'::jsonb)
    from (select b.id, b.jadval, b.kalit_oraligi, b.r2_key, b.qator_soni, b.sha256, b.bayt, b.yaratildi, b.ochirildi, b.tiklandi
            from public.t2_arxiv_bolak b
           where b.jadval = p_jadval and (p_before is null or b.id < p_before)
           order by b.id desc limit least(greatest(coalesce(p_limit, 200), 1), 1000)) x
$$;

-- ───────── 5. Snapshot nomzodlari: har obyektning so'nggi N snapshoti issiq ─────────
-- v1 (snapshot.sovuq_nomzod) = N=1. Bu yerda N sozlanadi; p_kun kundan yangi snapshotlar bloklari ham issiq qoladi.
create or replace function public.t2_arxiv_snap_nomzod_v2(p_kun integer default 30, p_songgi_n integer default 1, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
begin
  if p_kun is null or p_kun < 1 then raise exception 't2_arxiv_snap_nomzod_v2: p_kun >= 1' using errcode = '22023'; end if;
  if p_songgi_n is null or p_songgi_n < 1 or p_songgi_n > 50 then raise exception 't2_arxiv_snap_nomzod_v2: p_songgi_n 1..50' using errcode = '22023'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('xesh', n.xesh, 'jadval', n.jadval, 'qator_soni', n.qator_soni, 'bayt', n.bayt) order by n.bayt desc, n.xesh), '[]'::jsonb)
      from (
        select m.xesh, m.jadval, m.qator_soni, pg_column_size(m.qatorlar)::bigint as bayt
          from snapshot.bolak_mazmun m
         where m.qatorlar is not null
           and not exists (
             select 1 from snapshot.obyekt_snapshot_bolak b
               join (select s.id, s.obyekt_id, s.olingan_vaqt, row_number() over (partition by s.obyekt_id order by s.id desc) as rn from snapshot.obyekt_snapshot s) s2
                 on s2.id = b.snapshot_id
              where b.xesh = m.xesh and (s2.olingan_vaqt >= now() - make_interval(days => p_kun) or s2.rn <= p_songgi_n))
         order by pg_column_size(m.qatorlar) desc, m.xesh
         limit least(greatest(coalesce(p_limit, 50), 1), 5000)) n);
end $$;

-- ───────── 6. Siyosat: t2_signal sovuq arxivga (TS reyestri arxiv-siyosat.ts bilan mos) ─────────
insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_signal', 'qator-arxiv', 30, 'id', 'bigint', 'updated_at', null, null, 'ndjson.gz', 't2_arxiv_tikla_v1', 'yopilgan (resolved/dismissed) signallar; ochiq signal arxivlanmaydi')
on conflict (jadval) do update set rejim = excluded.rejim, saqlash_kun = excluded.saqlash_kun, kalit = excluded.kalit, kalit_tur = excluded.kalit_tur,
  vaqt = excluded.vaqt, shart_ustun = excluded.shart_ustun, shart_emas = excluded.shart_emas, format = excluded.format, tiklash = excluded.tiklash, izoh = excluded.izoh;

-- ───────── 7. Ruxsatlar ─────────
do $g$
declare f text;
begin
  foreach f in array array[
    'public._t2_arxiv_shart_v1(text)', 'public.t2_arxiv_batch_v1(text, integer, text)', 'public.t2_arxiv_ochir_v1(text, text, text[])',
    'public.t2_arxiv_reja_v1()', 'public.t2_arxiv_manifest_v1(text, integer, bigint)', 'public.t2_arxiv_snap_nomzod_v2(integer, integer, integer)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $g$;

comment on function public._t2_arxiv_shart_v1(text) is 'Arxiv sovuq-sharti: muhr oynasidan oldingi o''zgarish yozuvlari (muhr jadvali orqali). versiya: tarix (qator o''zgarish tarixi, faol/almashtirilgan farqsiz).';

commit;
