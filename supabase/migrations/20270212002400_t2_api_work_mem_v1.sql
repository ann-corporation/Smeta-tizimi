-- T2 disk IO: t2_f2_tafsilot spill (temp files) -> sort in memory.
--
-- SABAB (prod pg_stat_statements, 2026-12-04..09): PostgREST so'rovi
--   select * from t2_f2_tafsilot where obyekt_id=$1 and tur=$2 and kompaniya_id = any($3)
--   order by akt_qator_id limit 200000
-- keng (~290 bayt) qatorlarni aq.id bo'yicha tartiblaydi. Katta obyektda (11 799 qator ~ 3.4 MB)
-- "Sort Method: external merge Disk: 3424kB" — work_mem 2184kB dan oshadi. 85 chaqiruv = 151 MB temp.
-- Reja o'zi yaxshi (indeks bilan nested loop, 48k buffer hit, 65 ms); faqat sort diskka tushadi.
-- Indeks yetishmayapti deb topilmadi, view qayta yozish sortni toraytira olmaydi (PG tuple'ni
-- join'dan keyin tartiblaydi), shuning uchun PostgREST ulanish roli uchun work_mem 2 MB -> 16 MB.
--
-- Xavfsizlik: work_mem har sort/hash tugun uchun; PostgREST pool kichik, Free tarifda 16 MB xavfsiz.
-- Pul natijasi o'zgarmaydi (faqat sort xotirada bajariladi). Jadval/view/funksiya o'zgarmaydi.
-- Yangi ulanishlardan boshlab kuchga kiradi.

alter role authenticator set work_mem = '16MB';
