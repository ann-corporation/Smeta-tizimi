-- HISOB KESH qaytarish: asl 6 funksiya tegilmagan; yangi keshli funksiyalar, triggerlar, jadvallar va cron olib tashlanadi.
-- Eslatma: chaqiruvchilar (frontend/functions/MCP) avval asl nomlarga qaytarilishi shart.
do $c$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 't2_hisob_kesh_tozala') then perform cron.unschedule('t2_hisob_kesh_tozala'); end if; end $c$;

drop function if exists public.t2_kesh_nakopitelniy_v1(bigint, bigint, date, integer, boolean, integer);
drop function if exists public.t2_kesh_ostatka_paket_v1(bigint, bigint, bigint[]);
drop function if exists public.t2_kesh_financials_v1(bigint, bigint, bigint[]);
drop function if exists public.t2_kesh_akt_reestr_v1(bigint, bigint, text);
drop function if exists public.t2_kesh_akt_summa_v1(bigint, bigint);
drop function if exists public.t2_kesh_rahbar_panel_v1(bigint, bigint, date, date, bigint);

do $$
declare r record; v_op text;
begin
  for r in select * from (values ('public.t2_qator_bajarilmadi'),('public.t2_smeta_ozgarish'),('public.t2_smeta_revision'),('public.t2_erp_taminot'),('public.t2_forma3'),
      ('public.t2_tolov'),('public.t2_xarajat'),('public.t2_sklad_qoldiq'),('public.t2_shartnoma'),('public.t2_shartnoma_ds'),('public.t2_loyiha'),
      ('public.t2_f2_reestr_jami'),('public.t2_signal'),('public.t2_nakrutka')) v(tbl)
  loop
    if to_regclass(r.tbl) is null then continue; end if;
    foreach v_op in array array['INSERT','UPDATE','DELETE'] loop
      execute format('drop trigger if exists %I on %s', 't2_hisob_oqim_' || lower(v_op), r.tbl);
    end loop;
  end loop;
end $$;
drop function if exists public._t2_hisob_oqim_obyekt_tr();
drop function if exists public._t2_hisob_oqim_komp_tr();
drop function if exists public.t2_hisob_kesh_tozala_v1(integer, bigint, integer);
drop function if exists public._t2_kesh_yoz(text, bigint, bigint, text, text, jsonb, integer);
drop function if exists public._t2_kesh_ol(text, bigint, text, text);
drop function if exists public._t2_hisob_versiya_v1(bigint, bigint, text, text, text);
drop function if exists public._t2_hisob_kod_v1();
drop table if exists public.t2_hisob_kesh;
drop table if exists public.t2_hisob_oqim;
-- t2_obyekt_jurnal indekslari F0 ga tegishli: tegilmaydi.
