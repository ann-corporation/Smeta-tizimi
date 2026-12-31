-- 20270304130000 rollback: qobiq olinadi, t2_kutilmoqda_v1 o'z nomi va tanasi bilan qaytadi. Berilgan topshiriqlar (t2_topshiriq) o'z joyida qoladi.
-- Bayon jadvallari faqat BO'SH bo'lsa o'chadi: yozilgan bayon yo'qolmaydi.
do $$
declare f regprocedure; v_bosh boolean := true;
begin
  if to_regprocedure('public._t2_kutilmoqda_planyorkasiz_v1(bigint,bigint,integer,integer,bigint)') is not null then
    if position('_t2_kutilmoqda_planyorkasiz_v1' in pg_get_functiondef('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure)) > 0 then
      drop function public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint);
      alter function public._t2_kutilmoqda_planyorkasiz_v1(bigint, bigint, integer, integer, bigint) rename to t2_kutilmoqda_v1;
    else   -- keyinroq boshqa migratsiya to'liq almashtirgan: uning tanasi qoladi
      drop function public._t2_kutilmoqda_planyorkasiz_v1(bigint, bigint, integer, integer, bigint);
    end if;
  end if;
  if to_regclass('public.t2_planyorka') is not null then execute 'select not exists (select 1 from public.t2_planyorka)' into v_bosh; end if;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 't2\_planyorka%' or p.proname like '\_t2\_planyorka%') loop
    execute format('drop function %s', f);
  end loop;
  if v_bosh then
    drop table if exists public.t2_planyorka_band; drop table if exists public.t2_planyorka_tomon; drop table if exists public.t2_planyorka;
  else
    raise notice 't2_planyorka da yozuv bor: jadvallar saqlandi';
  end if;
end $$;
