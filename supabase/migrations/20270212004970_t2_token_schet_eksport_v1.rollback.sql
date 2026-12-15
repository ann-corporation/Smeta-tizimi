-- Qaytarish: t2_token_schet_eksport_v1. Schet orqali kreditlangan tokenlar BU yerda qaytarilmaydi (t2_token_harakat daftari o'zgarmaydi).
drop function if exists public.t2_kompaniya_eksport_tekshir_v1(bigint, bigint);
drop function if exists public.t2_kompaniya_eksport_tugat_v1(bigint, bigint, text, jsonb);
drop function if exists public.t2_kompaniya_eksport_boshla_v1(bigint, bigint, uuid);
drop function if exists public.t2_token_schet_holat_v1(bigint, bigint, text, text, uuid);
drop function if exists public.t2_token_schet_boshqaruv_royxat_v1(bigint, text);
drop function if exists public.t2_token_schet_royxat_v1(bigint, bigint);
drop function if exists public.t2_token_schet_yarat_v1(bigint, bigint, text, uuid);
drop function if exists public.t2_token_rekvizit_saqla_v1(bigint, text, text, text, text, text, text, text, uuid, numeric, boolean);
drop function if exists public.t2_token_rekvizit_ol_v1(bigint);
drop function if exists public._t2_token_rekvizit_tayyor_v1();
drop table if exists public.t2_kompaniya_eksport_log;
drop table if exists public.t2_token_schet;
drop function if exists public._t2_token_schet_trg();
drop table if exists public.t2_token_platforma_rekvizit;

do $$ begin if to_regclass('public.t2_arxiv_siyosat') is not null then delete from public.t2_arxiv_siyosat where jadval = 't2_kompaniya_eksport_log'; end if; end $$;
