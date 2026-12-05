-- ROLLBACK 20270204000400_baza_tozalash_v1: funksiyalar olib tashlanadi. Allaqachon sovutilgan bloklar R2 dan snapshot.sovuq_tikla bilan qaytadi (MCP avtomatik).
begin;
set local lock_timeout = '3s';
-- Onboarding: ochir_v1/shart asl (r2-arxiv 20270202000500) shaklga qaytadi (DELETE siyosati). Ustunlar xulosa/arxivlangan_at SAQLANADI (ma'lumot yo'qolmasin).
-- DIQQAT: rollbackdan keyin xulosalangan qatorlar 7 kundan eski deb qayta nomzod bo'ladi va o'chirilishi mumkin - avval arxivni to'xtating.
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
drop function if exists public.t2_arxiv_tozalash_onboarding_tikla_v1(text, jsonb);
drop function if exists public._t2_onboarding_xulosa_v1(jsonb);
drop function if exists public._t2_onboarding_xulosa_ruxsat_v1(text);
drop function if exists public.t2_arxiv_tozalash_snap_sovut_v1(text, bigint, integer, boolean);
drop function if exists public.t2_arxiv_tozalash_snap_tasdiqli_v1(integer, integer, boolean);
drop function if exists public._t2_arxiv_snap_sovuq_mi_v1(text, integer, boolean);
commit;
