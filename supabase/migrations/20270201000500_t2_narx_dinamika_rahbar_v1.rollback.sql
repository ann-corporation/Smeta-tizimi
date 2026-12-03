-- Rollback: NARX-DINAMIKA-F5. Faqat o'qish funksiyasi; ma'lumotga tegilmaydi.
begin;
drop function if exists public.t2_narx_dinamika_rahbar_v1(bigint, bigint, date, integer);
commit;
