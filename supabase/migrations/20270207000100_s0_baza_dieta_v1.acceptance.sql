-- Qabul (faqat o'qish): S0 baza dietasi qo'llangan — sozlamalar, funksiyalar, grantlar, cron joblari.
do $$
declare v_n integer;
begin
  select count(*) into v_n from public.t2_yb_sozlama where kalit in ('joy_siyrak', 'joy_min_soniya', 'joy_min_metr', 'joy_iz_max', 'joy_ttl_kun');
  if v_n <> 5 then raise exception 'S0_DIETA: joy_* sozlamalar to''liq emas: %', v_n; end if;
  if to_regprocedure('public.t2_yb_joy_tozala_v1(integer)') is null or to_regprocedure('public._t2_yb_joy_yoz_v1(bigint,numeric,numeric,integer)') is null then
    raise exception 'S0_DIETA: funksiyalar yo''q'; end if;
  if has_function_privilege('anon', 'public.t2_yb_joy_tozala_v1(integer)', 'execute') or has_function_privilege('authenticated', 'public.t2_yb_joy_tozala_v1(integer)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_yb_p2_joy_v1(bigint,jsonb)', 'execute') or has_function_privilege('anon', 'public.t2_yb_p1_joy_v1(bigint,jsonb)', 'execute') then
    raise exception 'S0_DIETA: grant noto''g''ri (faqat service_role)'; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then raise notice 'S0_DIETA: pg_cron yo''q — cron tekshiruvi o''tkazib yuborildi'; return; end if;
  select count(*) into v_n from cron.job where jobname in ('t2-cron-tarix-7kun', 't2-yb-joy-tozala') and active;
  if v_n <> 2 then raise exception 'S0_DIETA: 2 ta faol cron job kutilgan: %', v_n; end if;
end $$;
