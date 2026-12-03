-- ROLLBACK 20270204000400_baza_tozalash_v1: funksiyalar olib tashlanadi. Allaqachon sovutilgan bloklar R2 dan snapshot.sovuq_tikla bilan qaytadi (MCP avtomatik).
begin;
drop function if exists public.t2_arxiv_tozalash_snap_sovut_v1(text, bigint, integer, boolean);
drop function if exists public.t2_arxiv_tozalash_snap_tasdiqli_v1(integer, integer, boolean);
drop function if exists public._t2_arxiv_snap_sovuq_mi_v1(text, integer, boolean);
commit;
