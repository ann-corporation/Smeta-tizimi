-- Rollback: 20270212012600_t2_akt_rekvizit_v1 (faqat shu migratsiya obyektlari; akt jadvallariga tegilmaydi).
-- DIQQAT: t2_akt_rekvizit ichidagi kiritilgan rekvizitlar (raqam, sana, qog'oz jami, skan, manbalar) o'chadi; avval nusxa oling. Audit yozuvlari (t2_audit_log) qoladi.
drop function if exists public.t2_akt_rekvizit_ol_v1(bigint, bigint, bigint);
drop function if exists public.t2_akt_rekvizit_yoz_v1(bigint, bigint, bigint, integer, jsonb, text, uuid);
drop table if exists public.t2_akt_rekvizit;
