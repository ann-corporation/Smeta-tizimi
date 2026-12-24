-- 20270220200000 qabul tekshiruvi: FAQAT O'QISH. PTO faqat qoralama yaratadi; qayta hisoblash va ESF unga yopiq (o'qish 20270220220000 da ochiladi).
do $a$
declare d text; r record;
begin
  d := pg_get_functiondef('public.t2_forma3_yarat_v1(bigint,bigint,bigint,bigint,date,date,bigint[],text,uuid)'::regprocedure);
  if position('''bugalter'',''pto'') then' in d) = 0 then raise exception 't2_forma3_yarat_v1: pto qo''shilmagan'; end if;
  if position('''qoralama'', v_summa' in d) = 0 then raise exception 't2_forma3_yarat_v1: qoralama holati yo''q'; end if;
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
            and p.proname in ('t2_forma3_qayta_hisobla_v1', 't2_forma3_esf_holat_v1') loop
    if pg_get_functiondef(r.oid) ~ '''pto''' then raise exception '%: pto kirib qolgan', r.proname; end if;
  end loop;
  if has_function_privilege('anon', 'public.t2_forma3_yarat_v1(bigint,bigint,bigint,bigint,date,date,bigint[],text,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_forma3_yarat_v1(bigint,bigint,bigint,bigint,date,date,bigint[],text,uuid)', 'execute') then
    raise exception 't2_forma3_yarat_v1: brauzerga ochiq'; end if;
end $a$;
