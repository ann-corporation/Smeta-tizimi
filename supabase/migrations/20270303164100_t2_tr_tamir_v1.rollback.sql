-- 20270303164100 ni qaytarish. Yozuv bo'lsa jadvallar O'CHIRILMAYDI (TO va ta'mir tarixi yo'qolmasin) - faqat funksiyalar olinadi.
-- Mashina kartasidagi holat ('remontda') va ko'rsatkich o'z holicha qoladi: ular t2_tr_mashina ning haqiqiy qiymatlari.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_tr_tamir_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_tr_tamir_ol_v1(bigint, bigint, text, jsonb);
do $$ begin
  if to_regclass('public.t2_tr_tamir') is not null then execute 'drop function if exists public._t2_tr_tamir_json_v1(public.t2_tr_tamir, date, bigint[], boolean)'; end if;
end $$;
drop function if exists public._t2_tr_to_qoidalar_v1(bigint, bigint, numeric, numeric, date);
drop function if exists public._t2_tr_tamir_chiqim_v1(bigint, bigint[]);
drop function if exists public._t2_tr_tamir_karta_v1(bigint, bigint, boolean);
drop function if exists public._t2_tr_hisoblagich_qayd_v1(bigint, bigint, bigint, date, numeric, numeric, text, bigint, text);
drop function if exists public._t2_tr_hisoblagich_hisobla_v1(bigint, bigint);
drop function if exists public._t2_tr_korsatkich_v1(bigint);
drop function if exists public._t2_tr_to_muddat_v1(numeric, numeric, numeric, numeric, numeric, numeric, date, numeric, numeric, numeric, numeric, date);
drop function if exists public._t2_tr_to_mezon_v1(text, numeric, numeric, numeric, numeric);
drop function if exists public._t2_tr_tamir_doira_v1(bigint, bigint);
drop function if exists public._t2_tr_tamir_id_v1(jsonb, text);
do $$
declare v_bor boolean := false;
begin
  if to_regclass('public.t2_tr_to_qoida') is not null then
    execute 'select exists (select 1 from public.t2_tr_to_qoida) or exists (select 1 from public.t2_tr_to_yozuv) or exists (select 1 from public.t2_tr_tamir) or exists (select 1 from public.t2_tr_tamir_qism) or exists (select 1 from public.t2_tr_hisoblagich)' into v_bor;
    if not v_bor then execute 'drop table public.t2_tr_tamir_qism, public.t2_tr_tamir, public.t2_tr_to_yozuv, public.t2_tr_to_qoida, public.t2_tr_hisoblagich'; end if;
  end if;
end $$;
commit;
