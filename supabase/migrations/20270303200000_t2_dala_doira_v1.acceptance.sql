-- 20270303200000 qabul tekshiruvi: FAQAT O'QISH (yozuv yo'q, funksiyalar chaqirilmaydi).
do $a$
declare r record; d text;
begin
  for r in select * from (values
    ('public.t2_usta_fakt_qoralama_v1(bigint,bigint,bigint,date,jsonb,text,bigint,uuid)', array['DD-1', 'DD-2']),
    ('public.t2_usta_zayavka_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)', array['DD-1']),
    ('public.t2_hr_oy_v1(bigint,bigint,text)', array['DD-3']),
    ('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)', array['DD-4'])) v(f, belgi) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if exists (select 1 from unnest(r.belgi) b where position('/*' || b || '*/' in d) = 0) then raise exception '%: yamoq yo''q', r.f; end if;
    if has_function_privilege('anon', r.f, 'execute') or has_function_privilege('authenticated', r.f, 'execute') then raise exception '%: brauzerga ochiq', r.f; end if;
    if not has_function_privilege('service_role', r.f, 'execute') then raise exception '%: service_role yo''q', r.f; end if;
    if not exists (select 1 from pg_proc p where p.oid = r.f::regprocedure and p.prosecdef and p.proconfig::text like '%search_path%') then raise exception '%: security definer / search_path buzilgan', r.f; end if;
  end loop;
  if has_function_privilege('anon', 'public._t2_hr_kadr_doira_v1(bigint,bigint,bigint)', 'execute') or has_function_privilege('authenticated', 'public._t2_hr_kadr_doira_v1(bigint,bigint,bigint)', 'execute') then
    raise exception '_t2_hr_kadr_doira_v1: brauzerga ochiq'; end if;
end $a$;
