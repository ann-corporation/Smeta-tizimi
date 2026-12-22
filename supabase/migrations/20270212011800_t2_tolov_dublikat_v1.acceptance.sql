-- ACCEPTANCE 20270212011800 (to'lov dublikatlari). Faqat tuzilma va huquq; ma'lumot yozilmaydi. Oxirida ROLLBACK.
begin;
do $$
declare f text; v_oid oid;
begin
  foreach f in array array['public._t2_tolov_dublikat_juft_v1(bigint,bigint)', 'public.t2_tolov_dublikat_royxat_v1(bigint,bigint,integer)',
                           'public.t2_tolov_dublikat_tekshir_v1(bigint,bigint,bigint,numeric,date,text,text)',
                           'public.t2_tolov_dublikat_inkor_v1(bigint,bigint,bigint,bigint,text,uuid)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'TOLOV_DUBLIKAT: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'TOLOV_DUBLIKAT: anon/authenticated ochiq %', f;
    end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'TOLOV_DUBLIKAT: service_role yo''q %', f; end if;
  end loop;
  if has_table_privilege('authenticated', 'public.t2_tolov_dublikat_inkor', 'select') or has_table_privilege('anon', 'public.t2_tolov_dublikat_inkor', 'select') then
    raise exception 'TOLOV_DUBLIKAT: jurnal jadvali ochiq';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_tolov_dublikat_inkor'::regclass) then raise exception 'TOLOV_DUBLIKAT: RLS yoqilmagan'; end if;
  -- to'lov yozilmagan: mavjud to'lov funksiyalari tanasida yangi yordamchi chaqirilmaydi (o'zgarmagan)
  if pg_get_functiondef('public.t2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)'::regprocedure) ~ '_t2_tolov_dublikat' then
    raise exception 'TOLOV_DUBLIKAT: to''lov yo''li o''zgargan';
  end if;
end $$;
rollback;
