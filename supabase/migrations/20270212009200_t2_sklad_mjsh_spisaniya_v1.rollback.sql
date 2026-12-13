-- Rollback: material izi 2-bosqich (MJSh, spisaniya zanjiri, partiya izi). Mavjud M-29 (v1, v2, bekor), BERDIM, buyurtma va ombor
-- yozuvlari (t2_sklad_harakat, t2_sklad_qoldiq, t2_m29_hujjat) O'ZGARMAYDI — zanjir orqali yozilgan chiqimlar o'z joyida qoladi.
-- Diqqat: jadvallar o'chirilsa MJSh tayinlashlari, topshirish aktlari, kirim tasdiqlari va spisaniya imzolari tarixi yo'qoladi.
drop function if exists public.t2_sklad_partiya_izi_v1(bigint, bigint, bigint, text);
drop function if exists public.t2_sklad_navbatim_v1(bigint, bigint);
drop function if exists public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint);
drop function if exists public.t2_m29_tasdiq_bugalter_v1(bigint, bigint, bigint, text, text, uuid);
drop function if exists public.t2_m29_tasdiq_mjsh_v1(bigint, bigint, bigint, text, text, uuid);
drop function if exists public.t2_m29_tasdiq_pto_v1(bigint, bigint, bigint, text, jsonb, text, uuid);
drop function if exists public.t2_m29_tasdiq_yarat_v1(bigint, bigint, bigint, text, jsonb, uuid);
drop function if exists public.t2_sklad_mjsh_kirim_tasdiq_v1(bigint, bigint, bigint, numeric, text, uuid);
drop function if exists public.t2_sklad_mjsh_qabul_v1(bigint, bigint, bigint, jsonb, uuid);
drop function if exists public.t2_sklad_mjsh_tayinla_v1(bigint, bigint, bigint, bigint, text, uuid);
drop function if exists public._t2_sklad_mjsh_faol(bigint);
drop table if exists public.t2_m29_tasdiq;
drop table if exists public.t2_sklad_mjsh_kirim;
drop table if exists public.t2_sklad_mjsh_akt;
drop table if exists public.t2_sklad_mjsh;
drop function if exists public.t2_sklad_mjsh_qotir();
