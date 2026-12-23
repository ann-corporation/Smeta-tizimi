-- Rollback: 20270220150000_t2_yuk_tizim_narxi_v1. DIQQAT: kiritilgan tariflar va yuklardagi hisob izohi o'chadi (kerak bo'lsa avval nusxa oling).
-- Yukning e'lon qilingan narxi (narx_taklif_qqs_siz), takliflar va bronlar O'ZGARMAYDI.
drop trigger if exists t2_yb_yuk_tizim_narx_eskirdi on public.t2_yb_yuk;
drop function if exists public.t2_yb_platforma_tarif_saqla_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_platforma_tarif_ol_v1(bigint);
drop function if exists public.t2_yb_tarif_saqla_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_yb_tarif_ol_v1(bigint, bigint, jsonb);
drop function if exists public.t2_yb_narx_belgi_v1(bigint, jsonb);
drop function if exists public.t2_yb_narx_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_yb_narx_hisobla_v1(bigint, bigint, jsonb);
drop function if exists public._t2_yb_narx_asos(bigint, boolean);
drop function if exists public._t2_yb_tarif_yoz(bigint, bigint, jsonb);
drop function if exists public._t2_yb_tarif_json(bigint);
drop function if exists public._t2_yb_narx_tanlov_xato(jsonb);
drop function if exists public._t2_yb_narx_hisob(bigint, jsonb);
drop function if exists public._t2_yb_tarif_top(bigint, text);
drop function if exists public._t2_yb_mashina_sigimi(text);
drop function if exists public._t2_yb_yuk_sinfi(text);
drop function if exists public._t2_yb_tizim_narx_eskirdi();
alter table public.t2_yb_yuk drop column if exists tizim_narx_qqs_siz, drop column if exists tizim_narx_hisob, drop column if exists platforma_narx_qqs_siz;
drop table if exists public.t2_yb_tarif;
drop function if exists public._t2_yb_tarif_ozgarmas();
