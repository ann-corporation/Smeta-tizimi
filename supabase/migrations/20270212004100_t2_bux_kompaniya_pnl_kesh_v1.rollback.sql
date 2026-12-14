-- ROLLBACK: 20270212004100_t2_bux_kompaniya_pnl_kesh_v1. Jadval yaratilmagan; faqat funksiyalar, 3 oqim triggeri (3 jadvalda), cron va 'bux_pnl' kesh qatorlari.
begin;
do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2_bux_pnl_fon') then perform cron.unschedule('t2_bux_pnl_fon'); end if;
  end if;
end $c$;
drop function if exists public.t2_kesh_bux_pnl_fon_ishchi_v1(integer, interval);
drop function if exists public.t2_kesh_bux_pnl_v1(bigint, bigint, date, date, bigint[]);
drop function if exists public._t2_bux_pnl_kalit_v1(bigint, date, date, bigint[]);
drop function if exists public._t2_bux_pnl_hisobla_v1(bigint, bigint, date, date, bigint[]);
drop function if exists public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]);
drop function if exists public.t2_bux_kompaniya_pnl_v1(bigint, bigint, date, date, bigint[]);
drop function if exists public._t2_bux_pnl_kod_v1();
do $$
declare r record; v_op text;
begin
  for r in select * from (values ('public.t2_bux_provodka'), ('public.t2_bux_sozlama'), ('public.t2_sklad_harakat')) v(tbl) loop
    if to_regclass(r.tbl) is null then continue; end if;
    foreach v_op in array array['insert','update','delete'] loop
      execute format('drop trigger if exists %I on %s', 't2_hisob_oqim_' || v_op, r.tbl);
    end loop;
  end loop;
end $$;
delete from public.t2_hisob_kesh where tur = 'bux_pnl';
delete from public.t2_hisob_navbat where tur = 'bux_pnl';
commit;