-- 20270220130000 qaytarish: faqat OBT belgilari orasidagi yamoq olib tashlanadi, ta'rifning qolgan qismi o'zgarmaydi. Ma'lumotga tegilmaydi.
begin;
set local lock_timeout = '3s';
do $p$
declare d text;
begin
  d := pg_get_functiondef('public.t2_hr_xodimlar_v1(bigint,bigint)'::regprocedure);
  d := regexp_replace(d, '/\*OBT-1\*/.*?/\*/OBT-1\*/', '');
  d := regexp_replace(d, ' */\*OBT-2\*/.*?/\*/OBT-2\*/\n', '');
  execute d;
  d := pg_get_functiondef('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure);
  d := regexp_replace(d, '\n    /\*OBT-3\*/.*?/\*/OBT-3\*/', '');
  execute d;
  if position('OBT-' in pg_get_functiondef('public.t2_hr_xodimlar_v1(bigint,bigint)'::regprocedure)) > 0
     or position('OBT-' in pg_get_functiondef('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure)) > 0 then
    raise exception 'rollback: OBT yamog''i qoldi';
  end if;
end $p$;
comment on function public.t2_hr_xodimlar_v1(bigint, bigint) is null;
commit;
