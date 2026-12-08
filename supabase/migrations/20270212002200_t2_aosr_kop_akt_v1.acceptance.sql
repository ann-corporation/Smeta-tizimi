-- Qabul (migratsiyadan keyin, faqat o'qish): jadval/ustun/view/trigger bor, RLS, faqat service_role, 8-argumentli qoralama.
-- Ma'lumotli sinov: supabase/tests/aosr-kop-akt-pglite.mjs (sintetik PGlite).
do $$
declare f text; v_oid oid;
begin
  if to_regclass('public.t2_aosr_pozitsiya') is null then raise exception 'KOP_AKT: t2_aosr_pozitsiya yo''q'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_aosr_pozitsiya'::regclass) then raise exception 'KOP_AKT: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_aosr_pozitsiya', 'select') or has_table_privilege('authenticated', 'public.t2_aosr_pozitsiya', 'select')
     or has_table_privilege('anon', 'public.t2_aosr_natural_qamrov_v1', 'select') or has_table_privilege('authenticated', 'public.t2_aosr_natural_qamrov_v1', 'select') then
    raise exception 'KOP_AKT: anon/authenticated ga ochiq';
  end if;
  if (select count(*) from information_schema.columns where table_name = 't2_aosr_bog' and column_name in ('hajm_natural', 'birlik')) <> 2 then raise exception 'KOP_AKT: bog ustunlari yo''q'; end if;
  if not exists (select 1 from pg_trigger where tgname = 't2_aosr_bog_natural_tr' and not tgisinternal) then raise exception 'KOP_AKT: trigger yo''q'; end if;
  if (select count(*) from pg_proc where proname = 't2_aosr_asos_qoralama_v1' and pronamespace = 'public'::regnamespace) <> 1 then raise exception 'KOP_AKT: qoralama overload'; end if;
  foreach f in array array['public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)', 'public.t2_aosr_bog_hajm_v1(bigint,bigint,bigint,jsonb,uuid)',
                           'public.t2_aosr_pozitsiya_jami_v1(bigint,bigint,bigint,numeric,text,uuid)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'KOP_AKT: % yo''q', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'KOP_AKT: % anon/authenticated ochiq', f; end if;
  end loop;
  -- pul/smeta jadvallariga tegilmagan: t2_qator da natural ustun yo'q
  if exists (select 1 from information_schema.columns where table_name = 't2_qator' and column_name in ('hajm_natural', 'jami_natural')) then raise exception 'KOP_AKT: t2_qator o''zgargan'; end if;
end $$;
