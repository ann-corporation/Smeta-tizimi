-- BUX-SVERKA-F3-OBYEKT-BACKFILL-123 — kompaniya 123 dagi obyektsiz sverka F-3 larga obyekt_id yozish.
-- Muammo: t2_sverka_import_v1 / t2_sverka_yozuv_v1 F-3 (manba='sotuv') ni obyekt_id = NULL bilan yaratgan (36 qator kutilgan).
-- Yangi mantiq (migratsiya 20270212004920): public._t2_sverka_obyekt_v1(shartnoma_id) = shartnomadagi AYNAN BITTA faol obyekt (t2_shartnoma_bog),
-- bo'lmasa _t2_bux_sh_obyekt (t2_shartnoma_qoshimcha_bog, bitta bo'lsa). Aniqlanmasa qator O'ZGARMAYDI (NULL = noma'lum).
-- Faqat obyekt_id NULL bo'lgan qatorga yoziladi; boshqa maydon, summa, holat, versiya tegilmaydi. Yangi pul hisobi YO'Q.
--
-- ESLATMA: bu skript prodda ISHGA TUSHIRILMAGAN. Egasi alohida tasdiqlagandan keyin ishga tushiriladi.
-- Talab: migratsiya 20270212004920 qo'llangan bo'lishi kerak (funksiya yo'q bo'lsa skript to'xtaydi, hech narsa o'zgarmaydi).
--
-- ISHGA TUSHIRISH (psql, BITTA tranzaksiya, oldin/keyin jadvali chiqadi):
--   1) Sinov (standart, oxirida ROLLBACK):   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ops/bux-sverka-f3-obyekt-backfill-123.sql
--   2) Haqiqiy (oxirida COMMIT):             psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v tasdiq=true -f ops/bux-sverka-f3-obyekt-backfill-123.sql
-- Himoya: nomzod qatorlar 36 tadan oshsa (kutilmagan holat) skript xato bilan to'xtaydi.
\if :{?tasdiq}
\else
  \set tasdiq false
\endif

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $pre$
begin
  if to_regprocedure('public._t2_sverka_obyekt_v1(bigint,bigint)') is null then
    raise exception 'BACKFILL: migratsiya 20270212004920 qo''llanmagan (_t2_sverka_obyekt_v1 yo''q)';
  end if;
  if (select count(*) from public.t2_forma3 f where f.kompaniya_id = 123 and f.manba = 'sotuv' and f.obyekt_id is null) > 36 then
    raise exception 'BACKFILL: obyektsiz sotuv F-3 36 tadan ko''p - skript to''xtadi (kutilmagan holat, tekshiring)';
  end if;
end $pre$;

\echo '=== OLDIN: kompaniya 123 sotuv F-3 (obyekt holati) ==='
select count(*) as jami,
       count(*) filter (where obyekt_id is null) as obyektsiz,
       count(*) filter (where obyekt_id is null and public._t2_sverka_obyekt_v1(shartnoma_id) is not null) as aniqlanadigan,
       count(*) filter (where obyekt_id is null and public._t2_sverka_obyekt_v1(shartnoma_id) is null) as aniqlanmaydigan
  from public.t2_forma3 where kompaniya_id = 123 and manba = 'sotuv';

create temp table _bf_oldin on commit drop as
  select f.id, f.shartnoma_id, f.holat, f.sotuv_summa, public._t2_sverka_obyekt_v1(f.shartnoma_id) as yangi_obyekt
    from public.t2_forma3 f where f.kompaniya_id = 123 and f.manba = 'sotuv' and f.obyekt_id is null;

\echo '=== Yangilanadigan qatorlar (id, shartnoma, obyekt) ==='
select id, shartnoma_id, holat, sotuv_summa, yangi_obyekt from _bf_oldin order by id;

with u as (
  update public.t2_forma3 f set obyekt_id = b.yangi_obyekt
    from _bf_oldin b
   where f.id = b.id and f.kompaniya_id = 123 and f.obyekt_id is null and b.yangi_obyekt is not null
  returning f.id
)
select count(*) as yangilandi from u;

\echo '=== KEYIN: kompaniya 123 sotuv F-3 (obyekt holati) ==='
select count(*) as jami,
       count(*) filter (where obyekt_id is null) as obyektsiz,
       count(*) filter (where obyekt_id is not null) as obyektli
  from public.t2_forma3 where kompaniya_id = 123 and manba = 'sotuv';

\echo '=== Obyekt bo''yicha (keyin) ==='
select obyekt_id, count(*) as f3_soni, sum(sotuv_summa) as sotuv_summa
  from public.t2_forma3 where kompaniya_id = 123 and manba = 'sotuv' group by obyekt_id order by obyekt_id nulls first;

\echo '=== Natija: tasdiq=:tasdiq (true => COMMIT, aks holda ROLLBACK) ==='
\if :tasdiq
  commit;
  \echo 'COMMIT qilindi.'
\else
  rollback;
  \echo 'ROLLBACK qilindi (sinov rejimi). Haqiqiy ishga tushirish: -v tasdiq=true'
\endif
