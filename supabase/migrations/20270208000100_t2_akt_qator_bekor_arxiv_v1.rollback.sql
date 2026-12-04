-- ROLLBACK 20270208000100_t2_akt_qator_bekor_arxiv_v1. OGOHLANTIRISH: bekor F-2 qatorlari allaqachon arxivlangan bo'lsa, AVVAL ularni tikla
-- (POST /api/arxiv-tick {amal:'tikla', jadval:'t2_akt_qator', r2_key, sha256} yoki ops/scripts/r2-arxiv.mjs --tikla) - tiklash shu migratsiyadagi
-- t2_arxiv_tikla_v1 bilan (hosila triggerlarsiz) bajarilishi kerak; keyin rollback. Manifest (t2_arxiv_bolak) o'chirilmaydi.
-- Funksiyalar asl matniga qaytadi: _t2_arxiv_shart_v1 va t2_arxiv_ochir_v1 - 20270204000400 (#848, prod); t2_arxiv_tikla_v1 - 20261224300000.
begin;
set local lock_timeout = '3s';

-- manifest (t2_arxiv_bolak FK) bo'lsa siyosat 'saqlanadi' ga o'tadi (arxivlash to'xtaydi, manifest qoladi); bo'lmasa qator o'chiriladi.
update public.t2_arxiv_siyosat set rejim = 'saqlanadi', saqlash_kun = null, kalit = null, kalit_tur = null, vaqt = null, shart_ustun = null, shart_emas = null,
  format = '-', tiklash = '-', izoh = 'rollback 20270208000100: arxivlash to''xtatildi, manifest saqlanadi'
 where jadval = 't2_akt_qator' and exists (select 1 from public.t2_arxiv_bolak b where b.jadval = 't2_akt_qator');
delete from public.t2_arxiv_siyosat where jadval = 't2_akt_qator' and not exists (select 1 from public.t2_arxiv_bolak b where b.jadval = 't2_akt_qator');

create or replace function public._t2_arxiv_shart_v1(p_jadval text)
returns text language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case p_jadval
    when 't2_ozgarish' then
      ' and (q.jadval is distinct from ''t2_qator'' or (q.qator_id is not null'
      || ' and exists (select 1 from public.t2_qator_muhr m where m.qator_id = q.qator_id and m.yopildi is null)'
      || ' and q.vaqt < (select min(m2.asos_vaqt) from public.t2_qator_muhr m2 where m2.qator_id = q.qator_id and m2.yopildi is null)))'
    when 't2_signal' then
      ' and q.state in (''resolved'', ''dismissed'') and coalesce(q.resolved_at, q.updated_at) < now() - interval ''14 days'''
    when 't2_onboarding_command_log' then ' and q.arxivlangan_at is null and public._t2_onboarding_xulosa_ruxsat_v1(q.command)'
    else ''
  end
$$;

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
  if s.jadval = 't2_onboarding_command_log' then
    update public.t2_onboarding_command_log q
       set xulosa = public._t2_onboarding_xulosa_v1(q.natija),
           natija = public._t2_onboarding_xulosa_v1(q.natija) || jsonb_build_object('arxivlangan', true),
           arxivlangan_at = now()
     where q.operation_id = any (p_idlar::uuid[]) and q.arxivlangan_at is null
       and public._t2_onboarding_xulosa_ruxsat_v1(q.command)
       and q.created_at < now() - make_interval(days => s.saqlash_kun);
    get diagnostics v_n = row_count;
    update public.t2_arxiv_bolak set ochirildi = now() where id = m.id;
    return jsonb_build_object('ok', true, 'ochirildi', 0, 'xulosalandi', v_n, 'rejim', 'xulosa');
  end if;
  execute format('delete from public.%1$I q where q.%2$I = any($1::%3$s[]) and q.%4$I < now() - make_interval(days => %5$s)%6$s%7$s',
    s.jadval, s.kalit, s.kalit_tur, s.vaqt, s.saqlash_kun,
    case when s.shart_ustun is not null then format(' and q.%I is distinct from %L', s.shart_ustun, s.shart_emas) else '' end,
    public._t2_arxiv_shart_v1(s.jadval))
    using p_idlar;
  get diagnostics v_n = row_count;
  update public.t2_arxiv_bolak set ochirildi = now() where id = m.id;
  return jsonb_build_object('ok', true, 'ochirildi', v_n);
end $$;

create or replace function public.t2_arxiv_tikla_v1(p_jadval text, p_r2_key text, p_qatorlar jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare s public.t2_arxiv_siyosat; v_n bigint;
begin
  select * into s from public.t2_arxiv_siyosat where jadval = p_jadval and rejim = 'qator-arxiv';
  if not found then return jsonb_build_object('ok', false, 'code', 'JADVAL_NOMALUM'); end if;
  if not exists (select 1 from public.t2_arxiv_bolak where jadval = p_jadval and r2_key = p_r2_key) then return jsonb_build_object('ok', false, 'code', 'MANIFEST_YOQ'); end if;
  if jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) > 2000 then return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;
  execute format('insert into public.%1$I overriding system value select * from jsonb_populate_recordset(null::public.%1$I, $1) on conflict do nothing', s.jadval) using p_qatorlar;
  get diagnostics v_n = row_count;
  update public.t2_arxiv_bolak set tiklandi = now() where jadval = p_jadval and r2_key = p_r2_key;
  return jsonb_build_object('ok', true, 'kiritildi', v_n);
end $$;

do $g$
declare f text;
begin
  foreach f in array array['public._t2_arxiv_shart_v1(text)', 'public.t2_arxiv_ochir_v1(text, text, text[])', 'public.t2_arxiv_tikla_v1(text, text, jsonb)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $g$;

comment on function public._t2_arxiv_shart_v1(text) is 'Arxiv sovuq-sharti: muhr oynasidan oldingi o''zgarish yozuvlari (muhr jadvali orqali). versiya: tarix (qator o''zgarish tarixi, faol/almashtirilgan farqsiz).';

commit;
