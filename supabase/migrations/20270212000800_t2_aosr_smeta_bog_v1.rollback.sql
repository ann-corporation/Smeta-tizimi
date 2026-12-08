-- Rollback 20270212000800_t2_aosr_smeta_bog_v1: faqat yangi funksiyalar olib tashlanadi; t2_aosr_bog yozuvlari (tasdiqlangan bog'lar) saqlanadi.
drop function if exists public.t2_aosr_hajm_farq_v1(bigint, bigint, bigint, integer);
drop function if exists public.t2_aosr_avto_qoralama_v1(bigint, bigint, bigint, boolean, uuid, integer);
drop function if exists public.t2_aosr_yetishmaydi_v1(bigint, bigint, bigint, integer);
drop function if exists public._t2_aosr_yetishmaydi_v1(bigint);
drop function if exists public.t2_aosr_bog_ommaviy_v1(bigint, bigint, bigint, jsonb, boolean, boolean, uuid);
drop function if exists public.t2_aosr_bog_taklif_v1(bigint, bigint, bigint, integer);
drop function if exists public._t2_aosr_taklif_v1(bigint, bigint[], integer);
drop function if exists public._t2_aosr_tok_v1(text);
