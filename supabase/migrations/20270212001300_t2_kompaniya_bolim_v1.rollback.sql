-- Rollback: 20270212001300_t2_kompaniya_bolim_v1. DIQQAT: bo'limlar va a'zo bog'lari o'chadi (topshiriq.bolim_id ustuni ham).
drop trigger if exists t2_kompaniya_bolim_shablon_trg on public.t2_kompaniya;
drop function if exists public.t2_topshiriqlar_bolim_v1(bigint,bigint,text,text,bigint,bigint,boolean,integer,bigint);
drop function if exists public.t2_topshiriq_bolimga_ber_v1(bigint,bigint,uuid,text,bigint,bigint,text,text,date,bigint);
drop function if exists public.t2_kompaniya_bolim_toldir_v1(bigint,boolean,bigint[],uuid);
drop function if exists public.t2_kompaniya_bolim_shablon_v1(bigint,bigint,uuid);
drop function if exists public.t2_kompaniya_bolim_azo_v1(bigint,bigint,bigint,bigint,text,uuid);
drop function if exists public.t2_kompaniya_bolim_ochir_v1(bigint,bigint,bigint,uuid);
drop function if exists public.t2_kompaniya_bolim_yangila_v1(bigint,bigint,bigint,text,uuid);
drop function if exists public.t2_kompaniya_bolim_yarat_v1(bigint,bigint,text,text,uuid);
drop function if exists public.t2_kompaniya_bolim_royxat_v1(bigint,bigint);
drop function if exists public._t2_kompaniya_bolim_trg_v1();
drop function if exists public._t2_kompaniya_bolim_shablon_v1(bigint,text);
drop function if exists public._t2_kompaniya_bolim_op_v1(uuid,bigint,text);
drop function if exists public._t2_kompaniya_bolim_boshqaruv_v1(bigint,bigint);
drop index if exists public.t2_topshiriq_bolim_idx;
alter table public.t2_topshiriq drop column if exists bolim_id;
drop table if exists public.t2_kompaniya_bolim_azo;
drop table if exists public.t2_kompaniya_bolim;
