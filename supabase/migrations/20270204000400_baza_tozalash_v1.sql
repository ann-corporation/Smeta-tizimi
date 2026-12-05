-- 20270204000400 - BAZA TOZALASH v1 (docs/ops/BAZA_TOZALASH_REJA_2026-12.md). QO'LLANMAYDI (inspektor + egasi tasdiqlaydi). Cron YO'Q.
-- Maqsad: R2 nusxasi ALLAQACHON tasdiqlangan (r2_tasdiqlangan), lekin mazmuni bazada issiq turgan snapshot.bolak_mazmun bloklarini
-- (snapshot.sovuq_tikla yoki to'liqsiz sovutishdan keyin ~353 blok, ~47 MB) qayta sovutish. YANGI tozalash mexanizmi EMAS:
-- mavjud snapshot.sovuq_sovut ishlatiladi (u DB dagi matn sha256 = r2_sha256 ni o'zi qayta tekshiradi, aks holda NULL qilmaydi).
-- Qo'shimcha kafolatlar bu yerda:
--   * faqat SOVUQ blok: snapshot.sovuq_nomzod bilan BIR XIL qoida (p_kun kundan yangi snapshotlarda yo'q; p_songgi_ham=false bo'lsa obyektning so'nggi snapshotida ham yo'q);
--   * R2 obyektining HEAD hajmi (chaqiruvchi o'lchagan) bazadagi r2_bayt ga teng bo'lishi SHART (R2 manifestsiz/yo'q obyekt bilan NULL qilinmaydi);
--   * idempotent (allaqachon NULL - takror, 0 bayt), partiya <= 50, statement_timeout 30s, lock_timeout 3s, FAQAT service_role.
-- Tartib: AVVAL 20270202000500 (r2-arxiv); bu fayl `_t2_arxiv_shart_v1` va `t2_arxiv_ochir_v1` ni undan keyingi (onboarding qo'shilgan) shaklda qayta yozadi.
-- ESLATMA: bu DELETE/UPDATE diskni qaytarmaydi; hajm VACUUM FULL snapshot.bolak_mazmun dan keyin kamayadi (reja §6).
begin;
set local lock_timeout = '3s';

-- Yagona sovuqlik predikati (nomzod va sovutish ikkalasi shuni ishlatadi). snapshot.sovuq_nomzod bilan aynan bir xil mantiq.
create or replace function public._t2_arxiv_snap_sovuq_mi_v1(p_xesh text, p_kun integer, p_songgi_ham boolean)
returns boolean language sql stable security definer set search_path to '' as $$
  select not exists (
    select 1 from snapshot.obyekt_snapshot_bolak b
      join snapshot.obyekt_snapshot s on s.id = b.snapshot_id
     where b.xesh = p_xesh
       and (s.olingan_vaqt >= now() - make_interval(days => p_kun)
            or (not coalesce(p_songgi_ham, false)
                and s.id = (select max(x.id) from snapshot.obyekt_snapshot x where x.obyekt_id = s.obyekt_id))))
$$;

create or replace function public.t2_arxiv_tozalash_snap_tasdiqli_v1(p_kun integer default 30, p_limit integer default 10, p_songgi_ham boolean default false)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
begin
  if p_kun is null or p_kun < 1 or p_kun > 3650 then raise exception 't2_arxiv_tozalash_snap_tasdiqli_v1: p_kun 1..3650' using errcode = '22023'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('xesh', x.xesh, 'r2_key', x.r2_key, 'r2_sha256', x.r2_sha256, 'r2_bayt', x.r2_bayt, 'bayt', x.bayt) order by x.bayt desc, x.xesh), '[]'::jsonb)
      from (select m.xesh, m.r2_key, m.r2_sha256, m.r2_bayt, pg_column_size(m.qatorlar)::bigint as bayt
              from snapshot.bolak_mazmun m
             where m.qatorlar is not null and m.r2_tasdiqlangan is not null and m.r2_key is not null and m.r2_sha256 is not null and m.r2_bayt is not null
               and public._t2_arxiv_snap_sovuq_mi_v1(m.xesh, p_kun, p_songgi_ham)
             order by pg_column_size(m.qatorlar) desc, m.xesh
             limit least(greatest(coalesce(p_limit, 10), 1), 50)) x);
end $$;

create or replace function public.t2_arxiv_tozalash_snap_sovut_v1(p_xesh text, p_r2_bosh_bayt bigint, p_kun integer default 30, p_songgi_ham boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare m snapshot.bolak_mazmun; v bigint;
begin
  if p_kun is null or p_kun < 1 or p_kun > 3650 then return jsonb_build_object('ok', false, 'code', 'KUN_NOTOGRI'); end if;
  select * into m from snapshot.bolak_mazmun x where x.xesh = p_xesh;
  if not found then return jsonb_build_object('ok', false, 'code', 'BLOK_YOQ'); end if;
  if m.qatorlar is null then return jsonb_build_object('ok', true, 'bosh_bayt', 0, 'takror', true); end if;
  if m.r2_tasdiqlangan is null or m.r2_key is null or m.r2_sha256 is null then return jsonb_build_object('ok', false, 'code', 'R2_TASDIQLANMAGAN'); end if;
  if p_r2_bosh_bayt is null or m.r2_bayt is distinct from p_r2_bosh_bayt then return jsonb_build_object('ok', false, 'code', 'R2_HAJM_MOS_EMAS'); end if;
  if not public._t2_arxiv_snap_sovuq_mi_v1(p_xesh, p_kun, p_songgi_ham) then return jsonb_build_object('ok', false, 'code', 'ISSIQ'); end if;
  begin
    v := snapshot.sovuq_sovut(p_xesh, m.r2_sha256);   -- DB dagi matn sha256 = r2_sha256 ni YANA tekshiradi
  exception when check_violation then
    return jsonb_build_object('ok', false, 'code', 'SHA_MOS_EMAS');
  end;
  return jsonb_build_object('ok', true, 'bosh_bayt', v);
end $$;

-- ───────── ONBOARDING BUYRUQ JURNALI: qator O'CHIRILMAYDI, og'ir natija R2 ga + bazada kichik xulosa (inspektor qarori 04.12) ─────────
-- Nima uchun natija NULL emas: ~40 RPC takroriy operation_id da `select natija ... if found then return natija || takror` qiladi. natija NULL bo'lsa
-- (`NULL || jsonb` = NULL) bo'sh javob qaytardi yoki `if v_prev is not null` yo'li buyruqni QAYTA BAJARARDI. Shuning uchun natija og'ir mazmundan
-- KICHIK XULOSAGA (+ "arxivlangan": true) almashtiriladi: qator, operation_id, actor_id, command, created_at abadiy qoladi; takroriy chaqiruv
-- xulosani qaytaradi (hech qachon qayta bajarilmaydi, bo'sh emas). To'liq natija R2 da (manifest t2_arxiv_bolak), tiklash: t2_arxiv_tozalash_onboarding_tikla_v1.
alter table public.t2_onboarding_command_log add column if not exists xulosa jsonb, add column if not exists arxivlangan_at timestamptz;
comment on column public.t2_onboarding_command_log.xulosa is 'Natijaning kichik xulosasi (ok/code/holat/*_id skalyarlari, <= ~500 bayt); to''liq natija R2 da (t2_arxiv_bolak).';
comment on column public.t2_onboarding_command_log.arxivlangan_at is 'To''liq natija R2 ga arxivlangan va natija xulosaga almashtirilgan vaqt (NULL = to''liq natija bazada).';

create or replace function public._t2_onboarding_xulosa_v1(p jsonb)
returns jsonb language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $$
  with a as (
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) as v
      from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
     where jsonb_typeof(e.value) in ('number', 'string', 'boolean') and octet_length(e.value::text) <= 80
       and (e.key in ('ok', 'code', 'holat', 'status', 'xato', 'kod') or e.key ~ '(^|_)id$')),
  b as (
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) as v
      from jsonb_each((select v from a)) e where e.key in ('ok', 'code', 'holat', 'status', 'xato', 'kod'))
  select case when octet_length((select v from a)::text) <= 500 then (select v from a) else (select v from b) end
$$;

-- Ruxsat ro'yxati (allowlist): faqat shu buyruqlarning 7+ kunlik qatorlari xulosalanadi. Boshqa HAR QANDAY buyruq (jumladan noma'lum/NULL) xulosalanmaydi.
-- Ro'yxat supabase/tests/onboarding-rpc-inventory.json dan (holat='xavfsiz'); pglite testi tenglikni tekshiradi. Yangi RPC avtomatik "xavfli" hisoblanadi.
create or replace function public._t2_onboarding_xulosa_ruxsat_v1(p_command text)
returns boolean language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $$
  select coalesce(p_command in ('bajarilmadi_bekor', 'bux_bank_qabul_v1', 'bux_boshlash_v1', 'bux_davr_blok_v1', 'bux_hisob_saqla_v1', 'bux_kassa_bekor_v1', 'bux_moslik_saqla_v1', 'bux_saldo_bekor_v1', 'bux_storno_v1', 'forma3_f2_bog_v1', 'hr_kpi_qoida_saqla_v1', 'hr_tabel_saqla_v1', 'ish_joyi_qoshil', 'ish_joyi_taklif_yarat', 'smeta_versiya_bekor', 'smeta_versiya_moslik_yoz', 'smeta_versiya_qaror', 't2_shartnoma_hujjat_ajrat_v1', 't2_shartnoma_hujjat_bogla_v1', 'tolov_taqsimot_saqla_v1', 'usta_fakt_qoralama_v1', 'usta_zayavka_v1'), false)
$$;

-- ochir_v1: onboarding jurnali uchun DELETE o'rniga xulosalash (boshqa jadvallar - aynan r2-arxiv versiyasi). Manifest talabi va qayta tekshiruv saqlanadi.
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

-- _t2_arxiv_shart_v1: r2-arxiv (20270202000500) versiyasi + onboarding: allaqachon xulosalangan qator qayta nomzod bo'lmaydi.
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

-- Tiklash: R2 dan olingan to'liq natija xulosalangan qatorga qaytariladi (manifest majburiy; faqat shu operation_id lar; xulosa/arxivlangan_at qoladi - qayta arxivlanmaydi).
create or replace function public.t2_arxiv_tozalash_onboarding_tikla_v1(p_r2_key text, p_qatorlar jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare v_n bigint;
begin
  if not exists (select 1 from public.t2_arxiv_bolak where jadval = 't2_onboarding_command_log' and r2_key = p_r2_key) then return jsonb_build_object('ok', false, 'code', 'MANIFEST_YOQ'); end if;
  if jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) > 2000 then return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;
  update public.t2_onboarding_command_log q set natija = r.natija
    from jsonb_to_recordset(p_qatorlar) as r(operation_id uuid, natija jsonb)
   where q.operation_id = r.operation_id and q.arxivlangan_at is not null and r.natija is not null and jsonb_typeof(r.natija) = 'object';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'tiklandi', v_n);
end $$;

do $g$
declare f text;
begin
  foreach f in array array[
    'public._t2_arxiv_snap_sovuq_mi_v1(text, integer, boolean)',
    'public.t2_arxiv_tozalash_snap_tasdiqli_v1(integer, integer, boolean)',
    'public.t2_arxiv_tozalash_snap_sovut_v1(text, bigint, integer, boolean)',
    'public._t2_onboarding_xulosa_v1(jsonb)', 'public._t2_onboarding_xulosa_ruxsat_v1(text)', 'public.t2_arxiv_ochir_v1(text, text, text[])', 'public._t2_arxiv_shart_v1(text)',
    'public.t2_arxiv_tozalash_onboarding_tikla_v1(text, jsonb)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $g$;
comment on function public._t2_arxiv_shart_v1(text) is 'Arxiv sovuq-sharti (onboarding xulosasi bilan): muhr oynasidan oldingi o''zgarish yozuvlari (muhr jadvali orqali). versiya: tarix (qator o''zgarish tarixi, faol/almashtirilgan farqsiz).';

commit;
