-- ACCEPTANCE 20270227110000_t2_qabul_qarz_v1 (faqat o'qiydi).
do $acc$
declare f text; n text;
begin
  foreach f in array array['public._t2_tomon_f2_qabul_mi(bigint,bigint)', 'public._t2_qabul_xulosa_v1(bigint,bigint[],jsonb,jsonb,numeric,numeric)',
                           'public._t2_qabul_belgi_v1(bigint)', 'public._t2_tomon_qabul_mijoz_v1(bigint,jsonb)'] loop
    if to_regprocedure(f) is null then raise exception 'ACC: % yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'ACC: % anon/authenticated uchun ochiq', f;
    end if;
    if not (select p.prosecdef and p.provolatile = 's' from pg_proc p where p.oid = to_regprocedure(f)) then
      raise exception 'ACC: % security definer + stable emas', f;
    end if;
  end loop;
  foreach n in array array['t2_rahbar_panel_v1', 't2_kesh_rahbar_panel_v1', 't2_zakazchik_bugun_v1', '_t2_kutilmoqda_asos'] loop
    if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                    where s.nspname = 'public' and p.proname = n and position('qabul_qarz_v1' in p.prosrc) > 0) then
      raise exception 'ACC: % yamalmagan', n;
    end if;
  end loop;
end $acc$;
