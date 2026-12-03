-- ROLLBACK 20270202000500_r2_arxiv_v1. OGOHLANTIRISH: t2_signal allaqachon arxivlangan bo'lsa, avval qatorlarni tikla
-- (POST /api/arxiv-tick {amal:'tikla'} yoki ops/scripts/r2-arxiv.mjs --tikla), keyin rollback. Manifest (t2_arxiv_bolak) o'chirilmaydi.
begin;
set local lock_timeout = '3s';

-- t2_signal yana 'saqlanadi' (TS reyestridagi eski holat bilan bir xil)
update public.t2_arxiv_siyosat set rejim = 'saqlanadi', saqlash_kun = null, kalit = null, kalit_tur = null, vaqt = null, shart_ustun = null, shart_emas = null,
  format = '-', tiklash = '-', izoh = 'faol signallar' where jadval = 't2_signal';

-- asl batch/ochir (20261224300000) - qo'shimcha shartsiz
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
    'where q.%2$I < now() - make_interval(days => %4$s)%5$s%6$s order by q.%1$I limit %7$s) x',
    s.kalit, s.vaqt, s.jadval, s.saqlash_kun,
    case when s.shart_ustun is not null then format(' and q.%I is distinct from %L', s.shart_ustun, s.shart_emas) else '' end,
    case when p_after is not null then format(' and q.%I > %L::%s', s.kalit, p_after, s.kalit_tur) else '' end,
    v_lim);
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
  -- Muhr/soni va shart QAYTA tekshiriladi: o'zgargan/yangilangan qator o'chirilmaydi.
  execute format('delete from public.%1$I q where q.%2$I = any($1::%3$s[]) and q.%4$I < now() - make_interval(days => %5$s)%6$s',
    s.jadval, s.kalit, s.kalit_tur, s.vaqt, s.saqlash_kun,
    case when s.shart_ustun is not null then format(' and q.%I is distinct from %L', s.shart_ustun, s.shart_emas) else '' end)
    using p_idlar;
  get diagnostics v_n = row_count;
  update public.t2_arxiv_bolak set ochirildi = now() where id = m.id;
  return jsonb_build_object('ok', true, 'ochirildi', v_n);
end $$;

drop function if exists public.t2_arxiv_snap_nomzod_v2(integer, integer, integer);
drop function if exists public.t2_arxiv_manifest_v1(text, integer, bigint);
drop function if exists public.t2_arxiv_reja_v1();
drop function if exists public._t2_arxiv_shart_v1(text);

commit;
