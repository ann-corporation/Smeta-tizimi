-- ROLLBACK: 20270218110000_t2_yuk_reys_yakun_v1. Faqat funksiyalar; yozilgan xarajatlar (t2_xarajat) qoladi — kerak bo'lsa t2_xarajat_bekor_v1 bilan bekor qilinadi.
-- BEGIN/COMMIT yo'q.
drop function if exists public.t2_yb_p4_yakun_v1(bigint, bigint);
drop function if exists public.t2_yb_p4_dalil_ol_v1(bigint, bigint);
drop function if exists public.t2_yb_p4_xarajat_yoz_v1(bigint, bigint, uuid, jsonb);
