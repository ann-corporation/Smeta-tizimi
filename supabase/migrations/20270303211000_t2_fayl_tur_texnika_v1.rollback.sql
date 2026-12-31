-- Rollback 20270303211000: uch tur ro'yxatdan chiqadi.
begin;
set local lock_timeout = '3s';
do $yama$
declare d text;
begin
  if to_regprocedure('public._t2_hm_ochiq_tur_v1(text)') is null then return; end if;
  d := pg_get_functiondef('public._t2_hm_ochiq_tur_v1(text)'::regprocedure);
  execute replace(replace(replace(d, ' texnologik_karta ', ' '), ' texnika_defekt_vedomost ', ' '), ' texnika_to_grafik ', ' ');
end $yama$;
commit;
