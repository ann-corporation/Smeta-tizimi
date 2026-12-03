-- TUNGI-VACUUM-20261203 — tungi VACUUM (ANALYZE) cron joblari, NOFAOL (active = false) yaratiladi.
-- Sabab: Micro serverda disk IO zaxirasi tugaydi (82fc14be «kunduz tinch»); autovacuum kunduzi tasodifiy paytda ishga tushadi.
-- Qoida: og'ir texnik ish FAQAT kechasi (Toshkent 03:00-05:00 = UTC 22:00-00:00). Prod'ga ULANILMAGAN; yoqish — egasi qarori.
--
-- NEGA FUNKSIYA EMAS: VACUUM tranzaksiya blokida (funksiya ichida, yoki `set ...; vacuum ...` kabi ko'p-buyruqli satrda —
-- libpq simple-query yagona implitsit tranzaksiya) ishlamaydi. Shu sabab har jadval = BITTA ALOHIDA job, buyruq faqat bitta VACUUM.
-- Shuning uchun job ichida `set statement_timeout` / `set lock_timeout` YOZIB BO'LMAYDI. Himoya o'rniga:
--   SKIP_LOCKED — jadvalda qulf kutish kerak bo'lsa jadval o'tkazib yuboriladi (kutmaydi);
--   PARALLEL 0  — bitta jarayon (IO ni ko'paytirmaydi);
--   oddiy VACUUM (FULL EMAS) — SHARE UPDATE EXCLUSIVE: o'qish/yozishni bloklamaydi (faqat DDL va boshqa vacuum bilan to'qnashadi).
--
-- JADVAL (UTC; cron vaqti UTC). Band minutlar (mavjud tungi joblar): har minut t2_kesh_ogir_* (20-23,0 soat; yengil),
-- 21,22,23,24,51,52,53,54 (22-23 soat, katta kesh), 22:30 tg-tozala, 22:40 baza-hajm + solishtiruv, 23:15 cron-tarix-tozala,
-- 21:00 snapshot.kunlik (tungi 02:00 Toshkent). Quyidagi vaqtlar shulardan 4+ minut chetda:
--   22:05  t2_qator                          (140k qator, ~125 MB — eng katta; asl smeta)
--   22:12  t2_akt_qator
--   22:35  t2_qator_muhr
--   22:45  snapshot.bolak_mazmun             (issiq snapshot bloklari, toast)
--   23:05  snapshot.obyekt_snapshot_bolak
--   23:35  t2_audit_log
--   23:41  t2_smeta_ozgarish
--   23:43  t2_aosr
--   23:46  t2_ozgarish
--   23:48  t2_signal
-- Job nomlari: 't2-tungi-vacuum-<jadval>' (nuqta '_' ga almashtirilgan). Hammasi active = false. Yoqish (egasi):
--   select cron.alter_job(jobid, active := true) from cron.job where jobname like 't2-tungi-vacuum-%';
-- Jadval yo'q bo'lsa (to_regclass) job yaratilmaydi, warning. Migratsiyada o'z begin/commit YO'Q. Qaytarish: .rollback.sql.
-- TEKSHIRILMAGAN: pg_cron'ning prod versiyasi va `postgres` roli statement_timeout'i; manual VACUUM vacuum_cost_delay=0 (to'liq tezlikda IO).

do $cron$
declare
  j record;
  v_id bigint;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise warning 'pg_cron yoqilmagan — tungi vacuum joblari yaratilmadi';
    return;
  end if;
  for j in select * from (values
      ('public.t2_qator',                      '5 22 * * *'),
      ('public.t2_akt_qator',                  '12 22 * * *'),
      ('public.t2_qator_muhr',                 '35 22 * * *'),
      ('snapshot.bolak_mazmun',                '45 22 * * *'),
      ('snapshot.obyekt_snapshot_bolak',       '5 23 * * *'),
      ('public.t2_audit_log',                  '35 23 * * *'),
      ('public.t2_smeta_ozgarish',             '41 23 * * *'),
      ('public.t2_aosr',                       '43 23 * * *'),
      ('public.t2_ozgarish',                   '46 23 * * *'),
      ('public.t2_signal',                     '48 23 * * *')
    ) as v(jadval, jadval_cron) loop
    if to_regclass(j.jadval) is null then
      raise warning 'Jadval % yo''q — vacuum job yaratilmadi', j.jadval;
      continue;
    end if;
    if exists (select 1 from cron.job where jobname = 't2-tungi-vacuum-' || replace(j.jadval, '.', '_')) then
      perform cron.unschedule('t2-tungi-vacuum-' || replace(j.jadval, '.', '_'));
    end if;
    v_id := cron.schedule('t2-tungi-vacuum-' || replace(j.jadval, '.', '_'), j.jadval_cron,
                          format('vacuum (analyze, skip_locked, parallel 0) %s', j.jadval));
    perform cron.alter_job(v_id, active := false);   -- yoqish: egasi qarori
  end loop;
end $cron$;
