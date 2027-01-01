-- 20270304130100_t2_hamkor_yozish_tayyorlash_v1 acceptance: faqat o'qiydi.
do $$
declare x record; f text;
begin
  for x in select * from (values
    ('public._t2_imzochi_kontekst(bigint,bigint)', $q$_t2_tomon_aloqa_obyekt_v1$q$),
    ('public._t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', $q$_t2_imzochi_egasiz_v1$q$),
    ('public.t2_obyekt_imzochi_saqla_v1(bigint,bigint,bigint,text,text,bigint,text,text,text,uuid)', $q$; avval: $q$),
    ('public.t2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)', $q$_t2_tomon_oz_tolov_rad_v1$q$),
    ('public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_tomon_kunlik_chek_v1$q$),
    ('public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_kunlik_chek_v1$q$)
  ) v(imzo, belgi) loop
    if position(x.belgi in pg_get_functiondef(x.imzo::regprocedure)) = 0 then raise exception '% da yamoq yo''q: %', x.imzo, x.belgi; end if;
    if has_function_privilege('anon', x.imzo, 'execute') or has_function_privilege('authenticated', x.imzo, 'execute') then raise exception '% brauzerga ochiq', x.imzo; end if;
  end loop;
  foreach f in array array['public._t2_imzochi_egasiz_v1(public.t2_obyekt_imzochi)', 'public._t2_tomon_oz_tolov_rad_v1(bigint,bigint,bigint)', 'public._t2_tomon_kunlik_chek_v1(bigint,bigint,text)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then raise exception '% huquqi noto''g''ri', f; end if;
  end loop;
end $$;
