-- ORQAGA: 20270223120000. DIQQAT: yangi qoida bilan yozilgan provodkalar bo'lsa, orqaga qaytgandan keyingi birinchi «Hujjatlardan yangilash»
-- ularni eski qoidaga qaytaradi (storno + yangi yozuv). Avval buxgalter bilan kelishing. Jurnaldagi yozuvlar o'chirilmaydi.
-- t2_bux_eski_qoida jadvali va moslikdagi yangi 4 kalit ataylab qoldiriladi (zararsiz; qayta qo'llashda kerak).
begin;
do $$ begin
  if to_regprocedure('public._t2_bux_kerak_v3_s4asos(bigint)') is not null then
    drop function public._t2_bux_kerak_v3(bigint);
    drop function public._t2_bux_kerak_v4(bigint, boolean, jsonb);
    alter function public._t2_bux_kerak_v3_s4asos(bigint) rename to _t2_bux_kerak_v3;
  end if;
  if to_regprocedure('public._t2_bux_sverka_asos_v1(bigint,bigint,bigint,date,date)') is not null then
    drop function public.t2_bux_sverka_v1(bigint, bigint, bigint, date, date);
    alter function public._t2_bux_sverka_asos_v1(bigint, bigint, bigint, date, date) rename to t2_bux_sverka_v1;
    grant execute on function public.t2_bux_sverka_v1(bigint, bigint, bigint, date, date) to service_role;
  end if;
  if to_regprocedure('public._t2_bux_pnl_tenglik_asos_v1(bigint,bigint,date,date,bigint[])') is not null then
    drop function public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]);
    alter function public._t2_bux_pnl_tenglik_asos_v1(bigint, bigint, date, date, bigint[]) rename to t2_bux_pnl_tenglik_v1;
    grant execute on function public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]) to service_role;
  end if;
  if to_regprocedure('public._t2_bux_hujjat_nomi_s4asos(bigint,text,bigint)') is not null then
    drop function public._t2_bux_hujjat_nomi(bigint, text, bigint);
    alter function public._t2_bux_hujjat_nomi_s4asos(bigint, text, bigint) rename to _t2_bux_hujjat_nomi;
  end if;
end $$;
do $p$
declare d text; i integer; j integer;
begin
  if to_regprocedure('public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid,boolean)') is not null then
    d := pg_get_functiondef('public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid,boolean)'::regprocedure);
    d := regexp_replace(d, ', p_avans boolean DEFAULT false\)', ')');
    d := replace(d, 'v_tur := case when p_avans is true then ''avans'' else ''tolov'' end;', 'v_tur := ''tolov'';');
    i := position('if v_tid is not null and p_avans is true' in d); j := position('if v_tid is null then' in d);
    if i > 0 and j > i then d := left(d, i - 1) || substr(d, j); end if;
    drop function public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid, boolean);
    execute d;
    revoke all on function public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid) from public, anon, authenticated;
    grant execute on function public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid) to service_role;
  end if;
end $p$;
drop function if exists public.t2_kesh_bux_fakturalanmagan_v1(bigint, bigint);
drop function if exists public._t2_bux_avans_zachet(bigint, bigint[]);
drop function if exists public._t2_bux_zachet_foiz(bigint);
drop function if exists public.t2_bux_qayta_otkazish_korish_v1(bigint, bigint, integer);
drop function if exists public.t2_bux_qayta_otkazish_v1(bigint, bigint, jsonb, boolean, uuid);
drop function if exists public.t2_bux_akt_sverka_v1(bigint, bigint, bigint, date, date);
drop function if exists public.t2_bux_fakturalanmagan_v1(bigint, bigint);
-- t2_bux_qolda_provodka_v1 / kassa_yoz_v1 (p_tasdiq sukut false - eski chaqiruvlar ishlaydi), hisobot_v1 va _t2_bux_turlar:
-- to'liq eski tanasi kerak bo'lsa 20261126500100 / 20261216230000 / 20270204001700 dagi matnni qayta qo'llang.
commit;
