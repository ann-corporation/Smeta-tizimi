-- ACCEPTANCE 20270212014000_t2_nomalum_nol_emas_v1 (yengil: faqat katalog, biznes qatori o'qilmaydi/yozilmaydi; ROLLBACK).
-- Xulq isboti (F-3/baseline bor -> bayt-bayt bir xil; yo'q -> NULL + sabab): supabase/tests/nomalum-nol-emas-pglite.mjs.
begin;
set transaction read only;

do $acc$
declare d text; r record;
begin
  d := pg_get_functiondef('public.t2_qarz_svod_v1(bigint,bigint)'::regprocedure);
  if position('nomalum_nol_emas_v1' in d) = 0 then raise exception 'ACC A1: t2_qarz_svod_v1 belgisi yo''q'; end if;
  if position('''qarz_sabab'', ''F3_YOQ''' in d) = 0 then raise exception 'ACC A2: qarz_sabab yo''q'; end if;
  if position('f.sotuv_summa is not null' in d) = 0 then raise exception 'ACC A3: F-3 sotuv ta''rifi yo''q'; end if;

  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nomalum_nol_emas_v1' in d) = 0 or position('tez_v1' in d) = 0 then raise exception 'ACC B1: t2_nakopitelniy_v2 belgisi yo''q'; end if;
  if position('''narx_variance_summa'', vr_summa - baseline_summa,' in d) > 0 then raise exception 'ACC B2: jami variance himoyasiz qoldi'; end if;
  if position('''baseline_sabab'', ''BASELINE_YOQ''' in d) = 0 then raise exception 'ACC B3: baseline_sabab yo''q'; end if;

  for r in select p.oid::regprocedure as f, p.prosecdef, p.provolatile, coalesce(array_to_string(p.proconfig, ','), '') as cfg
             from pg_proc p
            where p.oid in ('public.t2_qarz_svod_v1(bigint,bigint)'::regprocedure,
                            'public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure) loop
    if not r.prosecdef then raise exception 'ACC C1: % SECURITY DEFINER emas', r.f; end if;
    if r.provolatile <> 's' then raise exception 'ACC C2: % STABLE emas', r.f; end if;
    if position('search_path=public, pg_temp' in r.cfg) = 0 then raise exception 'ACC C3: % search_path: %', r.f, r.cfg; end if;
    if not has_function_privilege('service_role', r.f::oid, 'execute') then raise exception 'ACC C4: % service_role grant yo''q', r.f; end if;
    if has_function_privilege('anon', r.f::oid, 'execute') or has_function_privilege('authenticated', r.f::oid, 'execute') then
      raise exception 'ACC C5: % anon/authenticated ga ochiq', r.f;
    end if;
  end loop;
end $acc$;

rollback;
