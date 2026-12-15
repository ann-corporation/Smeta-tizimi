-- Orqaga qaytarish: huquqiy rozilik daftari. DIQQAT: t2_royxat_rozilik dagi rozilik isbotlari o'chadi - faqat prodga qo'llanmagan/bo'sh holatda ishlating
-- (ma'lumot bo'lsa avval nusxa oling: select * from public.t2_royxat_rozilik). Daftar o'zgarmas trigger bilan himoyalangani uchun avval triggerlar olib tashlanadi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_boshqaruv_rozilik_v1(bigint, integer, text);
drop function if exists public.t2_royxat_rozilik_qaytar_v1(bigint, text, text, text, text, uuid);
drop function if exists public.t2_royxat_rozilik_yoz_v1(bigint, jsonb, text, text, text, text, uuid, text);
drop function if exists public.t2_royxat_rozilik_holat_v1(bigint);
drop function if exists public._t2_royxat_rozilik_holat_v1(bigint);
drop trigger if exists t2_royxat_rozilik_ozgarmas on public.t2_royxat_rozilik;
drop trigger if exists t2_royxat_rozilik_truncate on public.t2_royxat_rozilik;
drop table if exists public.t2_royxat_rozilik;
drop function if exists public._t2_royxat_rozilik_ozgarmas_v1();
do $$ begin if to_regclass('public.t2_arxiv_siyosat') is not null then delete from public.t2_arxiv_siyosat where jadval = 't2_royxat_hujjat_versiya'; end if; end $$;
drop table if exists public.t2_royxat_hujjat_versiya;
commit;