-- ROLLBACK 20270304110500_t2_bux_hisobdor_v1. Jurnal yozuvlari, xarajatlar va kassa orderlari QOLADI (o'zgarmas daftar); orderdagi xodim va avans hisobotlari o'chadi.
-- DIQQAT: avans hisobotlari ma'lumoti yo'qoladi. Yozilgan hisobot bo'lsa to'xtaydi: avval nusxa oling, keyin jadvallarni bo'shatib qayta yurgizing.
begin;
set local lock_timeout = '3s';
do $pre$ begin
  if to_regclass('public.t2_bux_hisobdor_hisobot') is not null and exists (select 1 from public.t2_bux_hisobdor_hisobot where holat = 'faol') then
    raise exception 'HISOBDOR_MALUMOT_BOR: amaldagi avans hisobotlari bor, rollback ularni yo''qotadi';
  end if;
end $pre$;
do $patch$
declare d text; n text;
begin
  d := replace(pg_get_functiondef('public._t2_bux_hujjat_nomi(bigint,text,bigint)'::regprocedure), E'\r', '');
  if position('bux_hisobdor_v1' in d) > 0 then
    n := regexp_replace(d, E'when p_tur = ''hisobdor'' then /\\* bux_hisobdor_v1 \\*/ [^\n]*\n\\s*', '');
    if position('bux_hisobdor_v1' in n) > 0 then raise exception '20270304110500 rollback: hujjat nomi yamog''i topilmadi'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public._t2_bux_hisob_seed(bigint)'::regprocedure);
  if position('BUX_HISOBDOR_4230_V1' in d) > 0 then
    n := regexp_replace(d, E'\\(''4230'', [^\n]*BUX_HISOBDOR_4230_V1 \\*/\\n\\s*', '');
    if position('BUX_HISOBDOR_4230_V1' in n) > 0 then raise exception '20270304110500 rollback: seed yamog''i topilmadi'; end if;
    execute n;
  end if;
end $patch$;
drop function if exists public.t2_bux_hisobdor_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_bux_hisobdor_v1(bigint, bigint, bigint);
drop function if exists public._t2_bux_hisobdor_qoldiq_v1(bigint, bigint);
drop function if exists public._t2_bux_hisobdor_kod_v1(bigint);
drop table if exists public.t2_bux_hisobdor_chek;
drop table if exists public.t2_bux_hisobdor_hisobot;
drop index if exists public.t2_bux_kassa_order_kadr_idx;
alter table public.t2_bux_kassa_order drop column if exists kadr_id;
delete from public.t2_bux_shablon where kalit = 'hisobdor.hisob';
delete from public.t2_bux_moslik where kalit = 'hisobdor.hisob';
-- 4230 hisobi: faqat ishlatilmagan kompaniyadan olinadi, birortasida yozuv bo'lsa balans qatorida ham qoladi.
delete from public.t2_bux_hisob h where h.kod = '4230' and h.standart and not exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = h.kompaniya_id and '4230' in (p.dt_kod, p.kt_kod));
update public.t2_bux_hisobot_qator set hisoblar = array_remove(hisoblar, '4230') where forma = 'balans' and kod = 'A5' and '4230' = any(hisoblar) and not exists (select 1 from public.t2_bux_hisob where kod = '4230');
notify pgrst, 'reload schema';
commit;
