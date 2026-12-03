-- Rollback: preview va yordamchi o'chadi; 7/5 argumentli imzolar tanasi 20270123000101 / 20261121000000 dagi matnga qaytarilishi kerak
-- (ularni qayta qo'llang: ushbu fayldan keyin shu ikki migratsiyadagi `_t2_summa_agg_v1` (7 arg) va `_t2_summa_paket_v1` (5 arg) ta'riflarini ishga tushiring).
begin;
drop function if exists public.t2_f2_qoralama_preview_v1(bigint, bigint, bigint, jsonb);
-- Eski tanalarni qayta qo'llashdan OLDIN 8/6 argumentli versiyalarni o'chirish mumkin emas (wrapper ularga tayanadi) - tartib: eski tana -> drop.
-- \i 20270123000101_t2_summa_transport_yagona.sql ; \i (paket 5 arg: 20261121000000 dagi blok)
drop function if exists public._t2_summa_paket_v1(bigint[], text, bigint[], date, date, jsonb);
drop function if exists public._t2_summa_agg_v1(bigint[], text, bigint[], date, date, text, text, jsonb);
drop function if exists public._t2_f2_qoralama_qator_v1(jsonb);
commit;
