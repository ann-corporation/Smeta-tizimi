-- ROLLBACK: 20270219100000_t2_iyerarxiya_v1. Jadval/trigger/indeks yaratilmagan: funksiya va uning kesh qatorlari o'chadi.
-- Ekran o'zi eski to'rt o'qishga qaytadi (razdel qavatisiz).
begin;
drop function if exists public.t2_kesh_iyerarxiya_v1(bigint, bigint);
delete from public.t2_hisob_kesh where tur = 'ier_razdel';
commit;
