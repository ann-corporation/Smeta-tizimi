-- Rollback 20270212009400_t2_aosr_reestr_sinx_v1. DIQQAT: generator_akt_id / generator_holat / generator_sinx ustunlari OLIB TASHLANADI
-- (generator bilan bog'lanish yo'qoladi; sinxron qayta ishlatilsa raqam bo'yicha qayta bog'lanadi). Sinxron to'ldirgan sana/PDF va 'qogoz' holati qoladi.
set local statement_timeout = '120s';
drop function if exists public.t2_aosr_reestr_sinx_v1(bigint,bigint,bigint,jsonb,boolean,boolean,uuid);
drop function if exists public._t2_aosr_sana_matn_v1(text);
-- ko'rinish 20270212003000 dagi ta'rifga qaytadi (create or replace ustun kamaytira olmaydi - drop + create)
drop view public.t2_aosr_reestr_v2;
create view public.t2_aosr_reestr_v2 as
 select a.id, a.kompaniya_id, a.obyekt_id, o.nom as obyekt, a.tur, a.raqam, a.sana, a.ish_nomi, a.ish_tavsifi,
        a.boshlanish_sana, a.tugash_sana, a.bajarilgan, a.blank_varianti, a.loyiha_tashkiloti, a.loyiha_hujjati,
        a.materiallar, a.chetlanishlar, a.keyingi_ishlar, a.komissiya, a.pdf_url, a.izoh, a.holat, a.versiya,
        a.yaratildi, a.yangilandi,
        (select count(*) from public.t2_aosr_bog b where b.aosr_id = a.id) as boglangan_ish_soni,
        (select count(*) from public.t2_lab_protokol_bog pb join public.t2_lab_protokol p on p.id = pb.protokol_id and p.holat <> 'bekor' where pb.aosr_id = a.id) as protokol_soni,
        a.seriya_id, sr.kod as seriya_kod, sr.nom as seriya_nom, a.subpudratchi_nom, a.asos_aosr_id, a.materiallar_json
   from public.t2_aosr a
   join public.t2_obyekt o on o.id = a.obyekt_id
   left join public.t2_aosr_seriya sr on sr.id = a.seriya_id;
revoke all on public.t2_aosr_reestr_v2 from public, anon, authenticated;
grant select, insert, update, delete, truncate, references, trigger on public.t2_aosr_reestr_v2 to service_role;
drop index if exists public.t2_aosr_generator_akt_uq;
alter table public.t2_aosr drop constraint if exists t2_aosr_generator_holat_check, drop constraint if exists t2_aosr_generator_akt_id_check;
alter table public.t2_aosr drop column if exists generator_sinx, drop column if exists generator_holat, drop column if exists generator_akt_id;
