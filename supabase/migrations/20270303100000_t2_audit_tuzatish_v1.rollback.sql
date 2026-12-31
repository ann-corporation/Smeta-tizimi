-- 20270303100000 qaytarilishi. DIQQAT: 1-qism qaytarilsa qaytarim yana noto'g'ri (qo'shilib) hisoblanadi - faqat nosozlikda.
do $p$
declare r record; d text; n text;
  nomlar constant text[] := array['t2_zakazchik_bugun_v1', 't2_sub_qamrov_hisob_kitob_v1', 't2_zakazchik_sverka_v1'];
begin
  for r in select p.oid from pg_proc p where p.proname = any (nomlar) and p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, '(case when (\w+)\.tur = ''qaytarim'' then )-abs\(\2\.summa\)( else \2\.summa end)', '\1-\2.summa\3', 'g');
    if n <> d then execute n; end if;
  end loop;
end $p$;

delete from public.t2_versiya_xabardorlik_ruxsat
 where nom in ('_t2_kesh_t2_qator_ins', '_t2_kesh_t2_qator_upd', '_t2_kesh_t2_qator_del',
               '_t2_narx_kesh_t2_qator_ins', '_t2_narx_kesh_t2_qator_upd', '_t2_narx_kesh_t2_qator_del');

do $r$
begin
  if to_regprocedure('public.t2_f2_resurs_tushgan_royxat_v1(bigint,bigint)') is not null then
    grant execute on function public.t2_f2_resurs_tushgan_royxat_v1(bigint, bigint) to authenticated;
  end if;
end $r$;

drop function if exists public.t2_kamchilik_triage_qaytar_v1(bigint[]);
