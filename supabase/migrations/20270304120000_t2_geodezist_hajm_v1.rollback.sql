-- 20270304120000_t2_geodezist_hajm_v1 - rollback. Faqat shu migratsiya yaratgan narsalar olib tashlanadi.
-- DIQQAT: hajm hisoblari o'chadi. Faktga o'tgan hajmlar va tasdiq navbati (t2_usta_fakt_qoralama) tegilmaydi, fayllar R2 da qoladi.
begin;
do $do$
declare d text; b integer; o integer; c constant text := $s$ /*/GEO-1*/
$s$;
begin
  d := pg_get_functiondef('public.t2_usta_fakt_qaror_v1(bigint,bigint,bigint[],text,text,uuid)'::regprocedure);
  b := position('  /*GEO-1*/' in d); o := position(c in d);
  if b > 0 and o > b then execute left(d, b - 1) || substr(d, o + length(c)); end if;
end $do$;
drop function if exists public.t2_aosr_ijro_geodezist_hajm_v1(bigint, bigint, bigint, bigint);
drop function if exists public.t2_aosr_ijro_hajm_holat_v1(bigint, bigint, bigint, text, jsonb, uuid);
drop function if exists public.t2_aosr_ijro_hajm_yoz_v1(bigint, bigint, bigint, bigint, jsonb, uuid);
drop function if exists public._t2_aosr_ijro_hajm_eskirgan_v1(bigint, bigint[]);
drop function if exists public._t2_aosr_ijro_olchov_yoza_v1(bigint, bigint);
drop function if exists public._t2_aosr_ijro_olchov_rad_v1(bigint, bigint, bigint, bigint);
drop function if exists public._t2_aosr_ijro_fakt_oraliq_v1(bigint, date, date);
drop function if exists public._t2_aosr_ijro_hajm_hisob_v1(text, jsonb);
drop function if exists public._t2_aosr_ijro_birlik_v1(text);
drop function if exists public._t2_aosr_ijro_son_v1(text, text, numeric);
drop table if exists public.t2_aosr_ijro_hajm_bog;
drop table if exists public.t2_aosr_ijro_hajm;
commit;
