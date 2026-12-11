-- T2 disk IO: t2_f2_qoralama_yangila_v1 temp spill -> work_mem 16MB funksiya ichida.
--
-- SABAB (prod pg_stat_statements, 2026-12-04..11): bu funksiya 56 chaqiruv = 1.8 GB temp (o'rtacha ~32 MB/chaqiruv).
-- Profil (prod, BITTA rollback tranzaksiya, akt №2130 = 7101 qator, 2.8 MB payload, raw_snapshot bilan):
--   work_mem 2184kB (postgres standart)  -> temp 85.7 MB, 14.6 s
--   work_mem 16MB                        -> temp 0 MB,    9.9 s
-- Kichik/o'rta aktlarda (7, 96, 1115 qator) standart work_mem da ham temp = 0: spill faqat katta aktlarda
-- (materialized CTE y/ex/ozg/ketdi + jsonb_agg tartibi tuple'larni xotirada ushlaydi).
-- SQL qayta yozish kerak emas: faqat work_mem. Funksiya matni, natija, pul hisobi O'ZGARMAYDI.
-- Funksiya darajasidagi sozlama barcha chaqiruvchini qoplaydi (MCP/postgres 2 MB, PostgREST/authenticator 8 MB).
-- Xavfsizlik: work_mem har sort/hash tugun uchun; Free tarifda bir vaqtda 1-2 chaqiruv, 16 MB xavfsiz.
-- Eslatma: kelajakda CREATE OR REPLACE bu funksiyani qayta yozsa, `set work_mem` ni saqlab qolish kerak (OR REPLACE sozlamani saqlaydi,
-- lekin DROP+CREATE yo'qotadi).

alter function public.t2_f2_qoralama_yangila_v1(bigint, bigint, bigint, integer, jsonb, uuid, text) set work_mem = '16MB';
