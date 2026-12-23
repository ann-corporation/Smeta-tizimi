-- Faqat o'qish funksiyalari: ma'lumotga ta'siri yo'q. Olib tashlansa suhbatdagi karta turini ko'rsatadi, nomi/holati o'rnida «hozir ko'rib bo'lmaydi» chiqadi.
drop function if exists public.t2_suhbat_hujjat_tanla_v1(bigint, bigint, text, text, integer);
drop function if exists public.t2_suhbat_hujjat_karta_v1(bigint, jsonb);
drop function if exists public._t2_suhbat_hujjat_karta_v1(bigint, text, bigint);
drop function if exists public._t2_suhbat_hujjat_holat_v1(text, bigint);
