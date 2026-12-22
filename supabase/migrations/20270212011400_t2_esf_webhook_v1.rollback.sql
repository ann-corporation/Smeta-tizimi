-- Rollback: 20270212011400_t2_esf_webhook_v1. Webhook jurnali o'chadi; t2_forma3.esf_holat qiymatlari (webhook yozgan bo'lsa ham) QOLADI.
drop function if exists public.t2_esf_webhook_qabul_v1(text, text, text, text, text);
drop index if exists public.t2_forma3_esf_tashqi_id_idx;
drop table if exists public.t2_esf_hodisa;
