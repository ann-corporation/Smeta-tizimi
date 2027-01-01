-- Acceptance 20270304100100: migratsiyadan keyin, BITTA tranzaksiya, ROLLBACK. Ma'lumotga tegmaydi. Xulqi — supabase/tests/buyurtma-zayavka-pglite.mjs da.
begin;
do $$
declare n int; f text;
begin
  foreach f in array array['public._t2_zayavka_buyurtma_band_v1(bigint)', 'public._t2_buyurtma_zayavka_tekshir_v1(bigint,jsonb)', 'public._t2_buyurtma_zayavka_yur_v1(bigint,bigint,bigint,bigint)'] loop
    if to_regprocedure(f) is null then raise exception '% yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception '% ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'service_role % ni chaqira olmaydi', f; end if;
    if not (select prosecdef and exists (select 1 from unnest(proconfig) c where c like 'search_path=%') from pg_proc where oid = f::regprocedure) then raise exception '%: SECURITY DEFINER yoki search_path yo''q', f; end if;
  end loop;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and ((proname = 't2_buyurtma_yarat_v1' and prosrc like '%_t2_buyurtma_zayavka_tekshir_v1%')
    or (proname in ('_t2_buyurtma_yarat_ichki', 't2_buyurtma_qabul_yakunla_v1') and prosrc like '%_t2_buyurtma_zayavka_yur_v1%') or (proname in ('t2_zayavka_navbatim_v1', 't2_zayavka_xarid_oldim_v1') and prosrc like '%_t2_zayavka_buyurtma_band_v1%'));
  if n <> 5 then raise exception 'yamalgan funksiya 5 o''rniga %', n; end if;
  if public._t2_zayavka_buyurtma_band_v1(-1) <> 0 then raise exception 'yo''q so''rovda band miqdor 0 emas'; end if;
  raise notice 'buyurtma va ta''minot so''rovi -- OK';
end $$;
rollback;
