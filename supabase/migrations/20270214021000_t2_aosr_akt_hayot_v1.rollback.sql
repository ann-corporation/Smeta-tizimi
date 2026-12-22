-- Rollback 20270214021000_t2_aosr_akt_hayot_v1. DIQQAT: akt tarixi (t2_aosr_hodisa), qoralama_belgi va manba_aosr_id YO'QOLADI
-- (o'tkazilgan aktlar yangi obyektida qoladi). Akt ma'lumotlari o'chirilmaydi.
set local statement_timeout = '120s';
drop function if exists public.t2_aosr_nusxa_v1(bigint,bigint,bigint,jsonb,boolean,uuid);
drop function if exists public.t2_aosr_kochir_v1(bigint,bigint,bigint,bigint,text,integer,text,boolean,uuid);
drop function if exists public.t2_aosr_tasdiqla_v1(bigint,bigint,bigint[],boolean,boolean,uuid);
drop function if exists public._t2_aosr_hayot_takror_v1(uuid,bigint,text,bigint);
drop view if exists public.t2_aosr_hodisa_v1;
-- ko'rinish 20270212009400 dagi ta'rifga qaytadi (create or replace ustun kamaytira olmaydi - drop + create)
drop view public.t2_aosr_reestr_v2;
create view public.t2_aosr_reestr_v2 as
 select a.id, a.kompaniya_id, a.obyekt_id, o.nom as obyekt, a.tur, a.raqam, a.sana, a.ish_nomi, a.ish_tavsifi,
        a.boshlanish_sana, a.tugash_sana, a.bajarilgan, a.blank_varianti, a.loyiha_tashkiloti, a.loyiha_hujjati,
        a.materiallar, a.chetlanishlar, a.keyingi_ishlar, a.komissiya, a.pdf_url, a.izoh, a.holat, a.versiya,
        a.yaratildi, a.yangilandi,
        (select count(*) from public.t2_aosr_bog b where b.aosr_id = a.id) as boglangan_ish_soni,
        (select count(*) from public.t2_lab_protokol_bog pb join public.t2_lab_protokol p on p.id = pb.protokol_id and p.holat <> 'bekor' where pb.aosr_id = a.id) as protokol_soni,
        a.seriya_id, sr.kod as seriya_kod, sr.nom as seriya_nom, a.subpudratchi_nom, a.asos_aosr_id, a.materiallar_json,
        (select to_jsonb(s) - 'kompaniya_id' - 'aosr_id' from public.t2_aosr_sinov s where s.aosr_id = a.id) as sinov,
        a.generator_akt_id, a.generator_holat
   from public.t2_aosr a
   join public.t2_obyekt o on o.id = a.obyekt_id
   left join public.t2_aosr_seriya sr on sr.id = a.seriya_id;
revoke all on public.t2_aosr_reestr_v2 from public, anon, authenticated;
grant select, insert, update, delete, truncate, references, trigger on public.t2_aosr_reestr_v2 to service_role;
drop function if exists public._t2_aosr_qoralama_sabab_v1(public.t2_aosr);
drop table if exists public.t2_aosr_hodisa;
drop index if exists public.t2_qator_bolim_nom_idx;
drop index if exists public.t2_aosr_manba_idx;
alter table public.t2_aosr drop column if exists manba_aosr_id, drop column if exists qoralama_belgi;
