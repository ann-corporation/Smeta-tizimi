-- Acceptance: 20270208001300_t2_shartnoma_tolov_param_v1 (yozmaydi; oxirida rollback).
begin;
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 't2_shartnoma_tolov_param_v1' and p.prosecdef) then
    raise exception 'ACCEPT: t2_shartnoma_tolov_param_v1 (security definer) yo''q';
  end if;
  if has_function_privilege('anon', 'public.t2_shartnoma_tolov_param_v1(bigint,bigint,bigint,integer,jsonb,text,boolean,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_shartnoma_tolov_param_v1(bigint,bigint,bigint,integer,jsonb,text,boolean,uuid)', 'execute') then
    raise exception 'ACCEPT: anon/authenticated chaqira olmasligi kerak';
  end if;
  if not has_function_privilege('service_role', 'public.t2_shartnoma_tolov_param_v1(bigint,bigint,bigint,integer,jsonb,text,boolean,uuid)', 'execute') then
    raise exception 'ACCEPT: service_role chaqira olishi kerak';
  end if;
  -- Kalit tekshiruvlari ma'lumotsiz (a'zolik tekshiruvidan oldin rad etiladigan holatlar emas, shuning uchun faqat bo'sh/yaroqsiz manba)
  if (public.t2_shartnoma_tolov_param_v1(0, 0, 0, null, '{}'::jsonb))->>'code' <> 'PARAM_BOSH' then raise exception 'ACCEPT: bo''sh param rad etilmadi'; end if;
  if (public.t2_shartnoma_tolov_param_v1(0, 0, 0, null, '{"retention_foiz":1}'::jsonb, 'x'))->>'code' <> 'MANBA_INVALID' then raise exception 'ACCEPT: manba tekshiruvi'; end if;
  if (public.t2_shartnoma_tolov_param_v1(0, 0, 0, null, '{"retention_foiz":1}'::jsonb, 'qolda', false, null))->>'code' <> 'OPERATION_ID_REQUIRED' then raise exception 'ACCEPT: operation_id majburiy'; end if;
end $$;
rollback;
