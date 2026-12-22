-- Rollback: 20270212012800_t2_ozgarish_reestr_v1 (faqat shu migratsiya obyektlari; frontend «asos kiritilmagan» holatiga qaytadi).
drop function if exists public.t2_ozgarish_reestr_yoz_v1(bigint, bigint, bigint, bigint, text, text, text, uuid, text, text, bigint, bigint);
drop function if exists public.t2_ozgarish_reestr_ol_v1(bigint, bigint, bigint);
drop table if exists public.t2_ozgarish_reestr;
