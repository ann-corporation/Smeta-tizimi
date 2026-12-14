-- Qabul (migratsiyadan keyin, faqat o'qish): 3 funksiya bor, SECURITY DEFINER, faqat service_role, versiya izohi.
-- Ma'lumotli sinov (sintetik PGlite): supabase/tests/ekotizim-asos-pglite.mjs — #943 qidiruv qoidasi, so'rov -> qabul -> ikkala tomonda ko'rinish.
do $$
declare f text; v_oid oid;
begin
  foreach f in array array['public._t2_tomon_hamkor_holat_v1(bigint,bigint)','public.t2_tomon_qidir_v1(bigint,bigint,text,integer,bigint[])',
                           'public.t2_tomon_hamkor_surash_v1(bigint,bigint,bigint,text,uuid,boolean)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'TOMON-QIDIR: % yo''q', f; end if;
    if not exists (select 1 from pg_proc where oid = v_oid and prosecdef) then raise exception 'TOMON-QIDIR: % SECURITY DEFINER emas', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'TOMON-QIDIR: % anon/authenticated ochiq', f;
    end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'TOMON-QIDIR: % service_role yopiq', f; end if;
    if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'TOMON-QIDIR: % versiya izohi yo''q', f; end if;
  end loop;
end $$;
