-- QABUL (faqat o'qish): 20270223120000.
do $$
declare v_fn text;
begin
  foreach v_fn in array array[
    'public.t2_bux_qayta_otkazish_korish_v1(bigint,bigint,integer)', 'public.t2_bux_qayta_otkazish_v1(bigint,bigint,jsonb,boolean,uuid)',
    'public.t2_bux_qolda_provodka_v1(bigint,bigint,date,text,text,numeric,bigint,bigint,bigint,text,uuid,boolean)',
    'public.t2_bux_kassa_yoz_v1(bigint,bigint,text,date,numeric,text,bigint,bigint,bigint,text,uuid,boolean)',
    'public.t2_bux_sverka_v1(bigint,bigint,bigint,date,date)', 'public.t2_bux_pnl_tenglik_v1(bigint,bigint,date,date,bigint[])',
    'public.t2_bux_akt_sverka_v1(bigint,bigint,bigint,date,date)', 'public.t2_bux_fakturalanmagan_v1(bigint,bigint)',
    'public.t2_bux_hisobot_v1(bigint,bigint,date,date,text)', 'public.t2_kesh_bux_fakturalanmagan_v1(bigint,bigint)',
    'public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid,boolean)'] loop
    if to_regprocedure(v_fn) is null then raise exception 'QABUL: funksiya yo''q %', v_fn; end if;
    if has_function_privilege('authenticated', v_fn, 'execute') or has_function_privilege('anon', v_fn, 'execute') then raise exception 'QABUL: ochiq qolgan %', v_fn; end if;
    if not has_function_privilege('service_role', v_fn, 'execute') then raise exception 'QABUL: service_role ga grant yo''q %', v_fn; end if;
  end loop;
  if (select count(*) from public.t2_bux_shablon where shablon = 'pudratchi' and kalit in ('tolov.avans_kirim', 'tolov.avans_chiqim', 'avans.zachet_kirim', 'avans.zachet_chiqim')) <> 4 then
    raise exception 'QABUL: shablon qoidalari yo''q'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_bux_qolda_provodka_v1', 't2_bux_kassa_yoz_v1')) <> 2 then
    raise exception 'QABUL: eski imzo qolib ketgan'; end if;
  if not (public._t2_bux_turlar() @> array['zachet_sotuv', 'zachet_xarid']) then raise exception 'QABUL: zachet turlari yo''q'; end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.t2_bux_eski_qoida'::regclass) then raise exception 'QABUL: RLS yo''q'; end if;
end $$;
