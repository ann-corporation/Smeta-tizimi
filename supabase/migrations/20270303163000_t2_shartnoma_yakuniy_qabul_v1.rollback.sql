-- Rollback 20270303163000: ikki funksiya o'chadi; tarix jadvali FAQAT bo'sh bo'lsa. t2_shartnoma.yakuniy_qabul_sana ga tegilmaydi (ustun 20270208000500 niki).
do $$ begin
  if to_regclass('public.t2_shartnoma_yakuniy_qabul') is not null and exists (select 1 from public.t2_shartnoma_yakuniy_qabul) then
    raise exception 'ROLLBACK_TOXTADI: t2_shartnoma_yakuniy_qabul da yozuv bor (hujjat asosi va tuzatish sabablari yo''qoladi) - avval egasi bilan kelishing';
  end if;
end $$;
drop function if exists public.t2_shartnoma_tolov_qabul_yoz_v1(bigint, bigint, bigint, date, text, text, integer, uuid);
drop function if exists public.t2_shartnoma_tolov_qabul_holat_v1(bigint, bigint, bigint);
drop table if exists public.t2_shartnoma_yakuniy_qabul;
