-- 20270204000400 - BAZA TOZALASH v1 (docs/ops/BAZA_TOZALASH_REJA_2026-12.md). QO'LLANMAYDI (inspektor + egasi tasdiqlaydi). Cron YO'Q.
-- Maqsad: R2 nusxasi ALLAQACHON tasdiqlangan (r2_tasdiqlangan), lekin mazmuni bazada issiq turgan snapshot.bolak_mazmun bloklarini
-- (snapshot.sovuq_tikla yoki to'liqsiz sovutishdan keyin ~353 blok, ~47 MB) qayta sovutish. YANGI tozalash mexanizmi EMAS:
-- mavjud snapshot.sovuq_sovut ishlatiladi (u DB dagi matn sha256 = r2_sha256 ni o'zi qayta tekshiradi, aks holda NULL qilmaydi).
-- Qo'shimcha kafolatlar bu yerda:
--   * faqat SOVUQ blok: snapshot.sovuq_nomzod bilan BIR XIL qoida (p_kun kundan yangi snapshotlarda yo'q; p_songgi_ham=false bo'lsa obyektning so'nggi snapshotida ham yo'q);
--   * R2 obyektining HEAD hajmi (chaqiruvchi o'lchagan) bazadagi r2_bayt ga teng bo'lishi SHART (R2 manifestsiz/yo'q obyekt bilan NULL qilinmaydi);
--   * idempotent (allaqachon NULL - takror, 0 bayt), partiya <= 50, statement_timeout 30s, lock_timeout 3s, FAQAT service_role.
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

do $g$
declare f text;
begin
  foreach f in array array[
    'public._t2_arxiv_snap_sovuq_mi_v1(text, integer, boolean)',
    'public.t2_arxiv_tozalash_snap_tasdiqli_v1(integer, integer, boolean)',
    'public.t2_arxiv_tozalash_snap_sovut_v1(text, bigint, integer, boolean)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $g$;
commit;
