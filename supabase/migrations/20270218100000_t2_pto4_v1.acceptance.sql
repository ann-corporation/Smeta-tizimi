-- 20270218100000 qabul (faqat tekshiruv, ma'lumot yozilmaydi).
do $a$
declare r record;
begin
  select has_function_privilege('anon', p.oid, 'execute') as a, has_function_privilege('authenticated', p.oid, 'execute') as b,
         has_function_privilege('service_role', p.oid, 'execute') as s, p.provolatile as v into r
    from pg_proc p where p.oid = to_regprocedure('public.t2_obyekt_f2_bolim_paket_v1(bigint,bigint,bigint[])');
  if not found then raise exception 'A1: funksiya yo''q'; end if;
  if r.a or r.b or not r.s then raise exception 'A2: ruxsatlar noto''g''ri'; end if;
  if r.v <> 's' then raise exception 'A3: funksiya faqat o''qish (stable) bo''lishi kerak'; end if;
  if position('coalesce(h.smeta_hajm, 0) >= 0' in pg_get_functiondef('public._t2_summa_agg_v1(bigint[],text,bigint[],date,date,text,text,jsonb)'::regprocedure)) = 0 then
    raise exception 'A4: «smetadan oshgan» sharti yangilanmagan';
  end if;
end $a$;
