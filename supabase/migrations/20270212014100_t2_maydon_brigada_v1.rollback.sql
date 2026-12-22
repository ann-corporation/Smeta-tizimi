-- Rollback 20270212014100_t2_maydon_brigada_v1: faqat shu migratsiya yaratgan funksiya va jadvallar. Mavjud zayavkalar (t2_erp_taminot),
-- naryadlar va HR tabeli o'zgarmaydi. DIQQAT: jadvallardagi brigada, tabel, to'xtalish, imzo va kunlik hisobot yozuvlari o'chadi.
drop function if exists public.t2_maydon_ol_v1(bigint, bigint, text, jsonb);
drop function if exists public.t2_maydon_kunlik_hisobot_v1(bigint, bigint, uuid, bigint, date, jsonb);
drop function if exists public.t2_maydon_naryad_imzo_v1(bigint, bigint, uuid, bigint, text, text);
drop function if exists public.t2_maydon_material_sorov_v1(bigint, bigint, uuid, bigint, bigint, bigint, numeric, date, text);
drop function if exists public.t2_maydon_prostoy_bekor_v1(bigint, bigint, uuid, bigint, text);
drop function if exists public.t2_maydon_prostoy_yoz_v1(bigint, bigint, uuid, bigint, date, numeric, text, text, bigint, bigint, integer, text);
drop function if exists public.t2_maydon_davomat_yoz_v1(bigint, bigint, uuid, bigint, date, jsonb);
drop function if exists public.t2_maydon_brigada_azo_v1(bigint, bigint, uuid, bigint, bigint, text, date);
drop function if exists public.t2_maydon_brigada_saqla_v1(bigint, bigint, uuid, bigint, integer, text, bigint, text);
drop function if exists public._t2_maydon_brigadasi(bigint, bigint, date);
drop function if exists public._t2_maydon_javobgar(text);
drop function if exists public._t2_maydon_ruxsat(bigint, bigint, text, text);
drop function if exists public._t2_maydon_jurnal(bigint, uuid, text, bigint, jsonb);
drop function if exists public._t2_maydon_takror(bigint, uuid, text);
drop function if exists public._t2_maydon_bugun();
drop table if exists public.t2_maydon_kunlik_hisobot;
drop table if exists public.t2_maydon_naryad_imzo;
drop table if exists public.t2_maydon_material_sorov;
drop table if exists public.t2_maydon_prostoy;
drop table if exists public.t2_maydon_davomat;
drop table if exists public.t2_maydon_brigada_azo;
drop table if exists public.t2_maydon_brigada;
drop table if exists public.t2_maydon_operation;
