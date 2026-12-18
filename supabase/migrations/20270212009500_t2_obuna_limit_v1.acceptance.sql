-- Acceptance: 20270212009500_t2_obuna_limit_v1 (obuna + 5 soatlik / haftalik limit). Faqat o'qiydi (yozuv YO'Q); noto'g'ri bo'lsa xato ko'taradi.
do $$
begin
  if to_regclass('public.t2_obuna_reja') is null or to_regclass('public.t2_obuna_faol') is null
     or to_regclass('public.t2_obuna_oyna') is null or to_regclass('public.t2_obuna_sorov') is null then raise exception 'ACCEPT: obuna jadvallari yoq'; end if;
  -- seed: 5 reja; placeholder narx sotilmaydi
  if (select count(*) from public.t2_obuna_reja where kod in ('bepul', 'pro', 'max', 'jamoa_pro', 'jamoa_max')) <> 5 then raise exception 'ACCEPT: seed rejalar toliq emas'; end if;
  if exists (select 1 from public.t2_obuna_reja where coalesce(narx_belgilandi, false) and (oylik_som is null or yillik_som is null or limit_5soat is null or limit_hafta is null)) then
    raise exception 'ACCEPT: narx_belgilandi=true, lekin narx/limit toliq emas';
  end if;
  -- bir doirada bitta faol obuna
  if exists (select 1 from public.t2_obuna_faol where holat = 'faol' and daraja = 'kompaniya' group by kompaniya_id having count(*) > 1)
     or exists (select 1 from public.t2_obuna_faol where holat = 'faol' and daraja = 'shaxsiy' group by foydalanuvchi_id having count(*) > 1) then raise exception 'ACCEPT: takror faol obuna'; end if;
  -- yagona helper va triggerlar
  if to_regprocedure('public._t2_obuna_yech_v1(bigint,bigint,numeric,boolean,boolean)') is null then raise exception 'ACCEPT: helper yoq'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_harakat'::regclass and tgname = 't2_obuna_qaytarish_belgi' and not tgisinternal)
     or not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_harakat'::regclass and tgname = 't2_obuna_qaytarish_oyna' and not tgisinternal) then raise exception 'ACCEPT: qaytarish triggerlari yoq'; end if;
  if position('_t2_obuna_yech_v1' in pg_get_functiondef('public.t2_token_sarfla_v1(bigint,bigint,text,numeric,uuid,jsonb)'::regprocedure)) = 0
     or position('_t2_obuna_yech_v1' in pg_get_functiondef('public.t2_agent_sarf_yoz_v1(bigint,bigint,text,text,text,integer,integer,numeric,boolean)'::regprocedure)) = 0
     or position('_t2_obuna_yech_v1' in pg_get_functiondef('public.t2_agent_sarf_tekshir_v1(bigint,bigint)'::regprocedure)) = 0
     or position('_t2_obuna_yech_v1' in pg_get_functiondef('public.t2_disk_ortiqcha_yech_v1(date)'::regprocedure)) = 0
     or position('_t2_obuna_yech_v1' in pg_get_functiondef('public._t2_disk_qarz_yech_v1(bigint)'::regprocedure)) = 0 then raise exception 'ACCEPT: sarf yoli helperga ulanmagan'; end if;
  -- huquqlar: jadvallar yopiq, RPC lar faqat service_role
  if has_table_privilege('anon', 'public.t2_obuna_reja', 'select') or has_table_privilege('authenticated', 'public.t2_obuna_faol', 'select')
     or has_table_privilege('authenticated', 'public.t2_obuna_oyna', 'select') or has_table_privilege('authenticated', 'public.t2_obuna_sorov', 'select') then raise exception 'ACCEPT: obuna jadvali ochiq'; end if;
  if has_function_privilege('authenticated', 'public.t2_obuna_holat_v1(bigint,bigint)', 'execute')
     or has_function_privilege('anon', 'public.t2_boshqaruv_obuna_ber_v1(bigint,text,bigint,bigint,text,integer,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._t2_obuna_yech_v1(bigint,bigint,numeric,boolean,boolean)', 'execute') then raise exception 'ACCEPT: obuna RPC ochiq'; end if;
  if not has_function_privilege('service_role', 'public.t2_obuna_holat_v1(bigint,bigint)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_obuna_sorov_v1(bigint,bigint,text,text,integer,uuid)', 'execute') then raise exception 'ACCEPT: service_role RPC yoq'; end if;
end $$;
