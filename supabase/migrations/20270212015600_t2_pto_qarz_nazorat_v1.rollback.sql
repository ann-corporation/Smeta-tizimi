-- Rollback 20270212015600. DIQQAT: t2_juft_fakt_belgi va t2_obyekt_sinonim jadvallari foydalanuvchi kiritgan belgi/nomlarni saqlaydi;
-- jadval o'chirilsa ular yo'qoladi, shuning uchun jadvallar QOLDIRILADI (faqat funksiyalar olib tashlanadi; kesh yozuvlari tozalanadi).
begin;
drop function if exists public.t2_kesh_pto_qarz_v1(bigint, bigint, bigint, integer);
drop function if exists public._t2_pto_qarz_belgi_v1(jsonb, bigint);
drop function if exists public._t2_pto_qarz_hisob_v1(bigint);
drop function if exists public.t2_juft_fakt_belgi_v1(bigint, bigint, bigint, bigint, bigint, text, boolean, uuid);
drop function if exists public.t2_obyekt_sinonim_royxat_v1(bigint, bigint);
drop function if exists public.t2_obyekt_sinonim_yoz_v1(bigint, bigint, bigint, text, bigint, uuid);
delete from public.t2_hisob_kesh where tur = 'pto_qarz';
commit;
