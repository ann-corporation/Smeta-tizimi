-- Acceptance (BEGIN..ROLLBACK): funksiyalar bor, faqat service_role chaqiradi, ichki yadro hech kimga ochiq emas, bitta kirim = bitta faol kuzatuv.
begin;
do $$ declare f text; begin
  foreach f in array array['public.t2_haqiqiy_narx_yoz_v1(bigint,bigint,uuid,jsonb,jsonb)', 'public.t2_haqiqiy_narx_toldir_v1(bigint,bigint,integer,text,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'ACC1: % yoq', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ACC2: % anon/authenticated ga ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'ACC3: % service_role ga yopiq', f; end if;
  end loop;
  if has_function_privilege('service_role', 'public._t2_haqiqiy_narx_kirim_v1(bigint,bigint,uuid,bigint,numeric,text,numeric,text,jsonb,text)', 'execute') then raise exception 'ACC4: ichki yadro ochiq'; end if;
  if has_function_privilege('service_role', 'public._t2_ombor_narx_keyin_yoz_v1(bigint,bigint,bigint,numeric)', 'execute') then raise exception 'ACC6: ombor ichki yozuvchisi ochiq'; end if;
  if to_regprocedure('public._t2_pul_yaxlit_v1(numeric)') is null then raise exception 'ACC7: _t2_pul_yaxlit_v1 (20270204000900) yoq'; end if;
  if to_regclass('public.t2_narx_kuzatuv_prixod_bitta_uq') is null then raise exception 'ACC5: unique indeks yoq'; end if;
end $$;
rollback;
