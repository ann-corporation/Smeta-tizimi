-- ACCEPTANCE 20270215110000_t2_bitta_raqam_v1 (yengil: faqat katalog, biznes qatori o'qilmaydi/yozilmaydi; ROLLBACK).
-- Xulq isboti: supabase/tests/bitta-raqam-pglite.mjs.
begin;
set transaction read only;

do $acc$
declare r record; d text; n int := 0;
begin
  for r in select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname = any (array['t2_object_financials_v1','t2_rahbar_panel_v1','t2_kesh_rahbar_panel_v1','t2_pul_tahlil_v1','t2_moliya_tahlil_v1','_t2_fakt_minus_hisob_v1','_t2_hisob_kod_v1']) loop
    n := n + 1;
    d := pg_get_functiondef(r.oid);
    if r.proname = '_t2_hisob_kod_v1' then
      if position('''_t2_fakt_olchov_v1''' in d) = 0 then raise exception 'ACC: kod xeshi ro''yxatida _t2_fakt_olchov_v1 yo''q'; end if;
    elsif position('bitta_raqam_v1' in d) = 0 then raise exception 'ACC: % belgisi yo''q', r.proname; end if;
    if position('search_path=public, pg_temp' in coalesce(array_to_string(r.proconfig, ','), '')) = 0 then raise exception 'ACC: % search_path', r.proname; end if;
    if not has_function_privilege('service_role', r.oid, 'execute') then raise exception 'ACC: % service_role grant yo''q', r.proname; end if;
    if has_function_privilege('anon', r.oid, 'execute') or has_function_privilege('authenticated', r.oid, 'execute') then raise exception 'ACC: % anon/authenticated ga ochiq', r.proname; end if;
  end loop;
  if n <> 7 then raise exception 'ACC: 7 funksiya kutilgan, % topildi', n; end if;
end $acc$;

rollback;
