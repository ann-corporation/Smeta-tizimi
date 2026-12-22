-- Qabul (prodda ma'lumotni o'zgartirmaydi, oxirida rollback): funksiyalar bor, security definer, statement_timeout, faqat service_role,
-- PARAMS. Hisob READ ONLY tranzaksiyada ishlaydi va hech narsa yozmaydi. 1-2 obyektda o'lchov uchun pastdagi qatorlarni oching.
begin;
set transaction read only;
do $$
declare v_p record; v_f text;
begin
  for v_f in select unnest(array['public.t2_raqam_nazorat_v1(bigint,bigint,bigint)', 'public.t2_kesh_raqam_nazorat_v1(bigint,bigint,bigint,integer)', 'public.t2_raqam_hisob_izoh_v1(bigint,bigint,bigint)']) loop
    select p.prosecdef, p.proconfig into v_p from pg_proc p where p.oid = v_f::regprocedure;
    if not v_p.prosecdef then raise exception 'RAQAM_NAZORAT: % security definer emas', v_f; end if;
    if not (v_p.proconfig::text like '%statement_timeout=%') then raise exception 'RAQAM_NAZORAT: % statement_timeout yo''q', v_f; end if;
    if has_function_privilege('anon', v_f, 'execute') or has_function_privilege('authenticated', v_f, 'execute') then
      raise exception 'RAQAM_NAZORAT: % anon/authenticated ruxsati bor', v_f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public._t2_raqam_nazorat_hisob_v1(bigint)', 'execute') then raise exception 'RAQAM_NAZORAT: ichki funksiya ochiq'; end if;
  if (public.t2_raqam_nazorat_v1(null, null, null))->>'code' is distinct from 'PARAMS' then raise exception 'RAQAM_NAZORAT: PARAMS'; end if;
  if (public.t2_kesh_raqam_nazorat_v1(null, null, null))->>'code' is distinct from 'PARAMS' then raise exception 'RAQAM_NAZORAT: kesh PARAMS'; end if;
end $$;
-- Bitta obyektda (READ ONLY): ok=true; aktlar soni = F-2 (bekor/almashtirilgan chiqarilgan). Obyekt id ni almashtiring:
-- select (public._t2_raqam_nazorat_hisob_v1(152))->'jami';
-- explain (analyze, buffers) select public._t2_raqam_nazorat_hisob_v1(152);   -- temp read/written bo'lmasligi shart
rollback;
