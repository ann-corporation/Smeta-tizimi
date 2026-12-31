-- Acceptance 20270304100000: migratsiyadan keyin, BITTA tranzaksiya, ROLLBACK. Ma'lumotga tegmaydi. Xulqi — supabase/tests/buyurtma-qqs-muddat-pglite.mjs da.
begin;
do $$
declare n int; f text;
begin
  foreach f in array array['public._t2_buyurtma_shart_muddat_v1(jsonb,jsonb,bigint)', 'public._t2_qarz_asos_qqs_toldir_v1(bigint,bigint,numeric,text)', 'public.t2_buyurtma_qabul_yakunla_v1(bigint,bigint,uuid,bigint,bigint,numeric)'] loop
    if to_regprocedure(f) is null then raise exception '% yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception '% ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'service_role % ni chaqira olmaydi', f; end if;
    if not (select prosecdef and exists (select 1 from unnest(proconfig) c where c like 'search_path=%') from pg_proc where oid = f::regprocedure) then raise exception '%: SECURITY DEFINER yoki search_path yo''q', f; end if;
  end loop;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname = 't2_buyurtma_qabul_yakunla_v1';
  if n <> 1 then raise exception 't2_buyurtma_qabul_yakunla_v1 % nusxada', n; end if;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 't2_buyurtma_qabul_yakunla_v1' and prosrc like '%coalesce(v_b.qqs_foiz, 12)%') then raise exception 'noma''lum QQS hali 12 deb olinadi'; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and ((proname = 't2_buyurtma_yarat_v1' and prosrc like '%QQS_NOTOGRI%') or (proname = '_t2_buyurtma_yarat_ichki' and prosrc like '%_t2_buyurtma_shart_muddat_v1%') or (proname = 't2_buyurtmalar_v1' and prosrc like '%oyna_gacha%'));
  if n <> 3 then raise exception 'yamalgan funksiya 3 o''rniga %', n; end if;
  if public._t2_buyurtma_shart_muddat_v1('{}', '[{"muddat_kun": 3}, {}]', 1) <> '{}'::jsonb then raise exception 'muddati yozilmagan qator taxmin qilindi'; end if;
  raise notice 'buyurtma QQS stavkasi va muddati -- OK';
end $$;
rollback;
