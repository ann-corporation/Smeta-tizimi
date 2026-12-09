-- Rollback 20270212003000_t2_aosr_yadro_sxema_v1. DIQQAT: yangi jadvallar (seriya, shablon, sinov, ijro varaq/bog) va yangi ustunlar
-- (seriya_id, subpudratchi_nom, asos_aosr_id, materiallar_json, bosqich) OLIB TASHLANADI - ularda yozilgan ma'lumot yo'qoladi.
-- Avval 20270212003100.rollback.sql ni ishga tushiring (funksiyalar shu jadvallarga tayanadi).
-- Eski noyoblik indeksi qaytariladi: agar boshqa seriyalarda bir xil raqamli aktlar bo'lsa (masalan ikki seriyada №1) indeks yaratilmaydi -
-- avval o'sha aktlarning raqamini o'zgartiring yoki bekor qiling.
-- ko'rinish yangi ustunlarsiz qayta yaratiladi (create or replace ustun kamaytira olmaydi - drop + create):
drop view public.t2_aosr_reestr_v2;
create view public.t2_aosr_reestr_v2 as
 select a.id, a.kompaniya_id, a.obyekt_id, o.nom as obyekt, a.tur, a.raqam, a.sana, a.ish_nomi, a.ish_tavsifi,
        a.boshlanish_sana, a.tugash_sana, a.bajarilgan, a.blank_varianti, a.loyiha_tashkiloti, a.loyiha_hujjati,
        a.materiallar, a.chetlanishlar, a.keyingi_ishlar, a.komissiya, a.pdf_url, a.izoh, a.holat, a.versiya,
        a.yaratildi, a.yangilandi,
        (select count(*) from public.t2_aosr_bog b where b.aosr_id = a.id) as boglangan_ish_soni,
        (select count(*) from public.t2_lab_protokol_bog pb join public.t2_lab_protokol p on p.id = pb.protokol_id and p.holat <> 'bekor' where pb.aosr_id = a.id) as protokol_soni
   from public.t2_aosr a
   join public.t2_obyekt o on o.id = a.obyekt_id;
grant select, insert, update, delete, truncate, references, trigger on public.t2_aosr_reestr_v2 to service_role;

create unique index if not exists t2_aosr_obyekt_tur_raqam_uq on public.t2_aosr (obyekt_id, tur, raqam) where raqam is not null and holat <> 'bekor';
drop index if exists public.t2_aosr_obyekt_tur_raqam_v2_uq;
drop index if exists public.t2_aosr_seriya_raqam_uq;
drop index if exists public.t2_aosr_seriya_idx;
drop index if exists public.t2_aosr_asos_idx;

alter table public.t2_aosr drop constraint if exists t2_aosr_tur_check;
alter table public.t2_aosr add constraint t2_aosr_tur_check check (tur = any (array['aosr', 'oraliq_qabul', 'sinov']));
alter table public.t2_aosr drop constraint if exists t2_aosr_materiallar_json_check;
alter table public.t2_aosr drop constraint if exists t2_aosr_subpudratchi_nom_check;
alter table public.t2_aosr_bog drop constraint if exists t2_aosr_bog_bosqich_check;
alter table public.t2_aosr drop column if exists seriya_id;
alter table public.t2_aosr drop column if exists subpudratchi_nom;
alter table public.t2_aosr drop column if exists asos_aosr_id;
alter table public.t2_aosr drop column if exists materiallar_json;
alter table public.t2_aosr_bog drop column if exists bosqich;

drop table if exists public.t2_aosr_ijro_bog;
drop table if exists public.t2_aosr_ijro_varaq;
drop table if exists public.t2_aosr_sinov;
drop table if exists public.t2_aosr_shablon;
drop table if exists public.t2_aosr_seriya;
