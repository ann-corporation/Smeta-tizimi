-- Rollback: 20270304160000_t2_zanjir_taminot_v1 (faqat shu migratsiya obyektlari). Frontend funksiya yo'qligini ko'radi va zanjir tortmasini
-- «bazada hali yoqilmagan» deb ko'rsatadi; mavjud F-2/ombor/moliya oqimlari o'zgarmaydi.
drop function if exists public.t2_zanjir_yoz_v1(bigint, bigint, uuid, text, jsonb);
drop function if exists public.t2_zanjir_fakturalar_v1(bigint, bigint, bigint, integer);
drop function if exists public.t2_zanjir_navbat_v1(bigint, bigint, bigint, integer);
drop function if exists public.t2_zanjir_qator_v1(bigint, bigint, bigint);
drop function if exists public._t2_zanjir_kirim_doira_ok(bigint, bigint, bigint);
drop function if exists public._t2_zanjir_kirim_json(bigint, bigint, boolean);
drop function if exists public._t2_zanjir_kirimlar(bigint, bigint[]);
drop function if exists public._t2_zanjir_ajdod(bigint);
drop function if exists public._t2_zanjir_qaytish(bigint);
drop function if exists public._t2_zanjir_kirim_obyekt(bigint, bigint[], text, bigint, bigint, bigint);
drop function if exists public._t2_zanjir_faktura_kalit(text, text);
drop function if exists public._t2_zanjir_nom_kalit(text);
drop function if exists public._t2_zanjir_raqam_norm(text);
drop table if exists public.t2_zanjir_faktura_teg;
drop table if exists public.t2_zanjir_kirim_raqam;
drop table if exists public.t2_zanjir_bog;
