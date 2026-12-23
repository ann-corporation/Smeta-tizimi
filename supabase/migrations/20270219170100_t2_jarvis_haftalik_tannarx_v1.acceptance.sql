-- ACCEPTANCE 20270219170100 (faqat katalog, o'qish; ROLLBACK).
begin;
set transaction read only;
do $acc$
declare v_src text; v_nom text;
begin
  select p.prosrc into v_src from pg_proc p where p.oid = 'public.t2_jarvis_haftalik_taklif_v1(bigint,uuid)'::regprocedure and p.prosecdef;
  if v_src is null then raise exception 'ACC 1: funksiya yoki definer yo''q'; end if;
  foreach v_nom in array array['read.narx_tannarx','read.narx_dinamika','read.pul_qotgan','read.pto_qarz','read.yuk_holat','read.obyekt_pnl'] loop
    if (length(v_src) - length(replace(v_src, '''' || v_nom || '''', ''))) / (length(v_nom) + 2) <> 2 then raise exception 'ACC 2: % lug''at va yorliqda yo''q', v_nom; end if;
  end loop;
  if has_function_privilege('anon', 'public.t2_jarvis_haftalik_taklif_v1(bigint,uuid)', 'execute') or has_function_privilege('authenticated', 'public.t2_jarvis_haftalik_taklif_v1(bigint,uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_jarvis_haftalik_taklif_v1(bigint,uuid)', 'execute') then raise exception 'ACC 3: grant'; end if;
end $acc$;
rollback;